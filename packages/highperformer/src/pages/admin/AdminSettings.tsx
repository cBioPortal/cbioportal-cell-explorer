import { useState, type ReactNode } from 'react'
import { Button, Form, Input, Modal, Select, Space, Switch, Table, Tooltip, Typography, message } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, PlusOutlined } from '@ant-design/icons'
import { addFilter, reorderFilters, updateFilter } from './filtersApi'
import { filterState } from './filterMapping'
import { plural } from './statusIcons'
import type { AdminDataset, AdminFilter } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

const SAVED = 'Saved · live for visitors on next page load'
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/
const RESERVED = ['order', 'q', 'tab']
const MONO = { fontFamily: 'monospace' }

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** "Tumor grade" → "tumor_grade"; a leading digit gets an "f_" prefix so the key stays valid. */
function keyFromLabel(label: string): string {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return (/^[0-9]/.test(key) ? `f_${key}` : key).slice(0, 40).replace(/_+$/, '')
}

const isFed = (d: AdminDataset, f: AdminFilter) => {
  const kind = filterState(d, f).kind
  return kind === 'auto' || kind === 'set'
}

/** Datasets that only the given filter feeds: turning it off leaves them with no main filter. */
function orphanedBy(datasets: AdminDataset[], filters: AdminFilter[], target: AdminFilter): number {
  const others = filters.filter((f) => f.enabled && f.key !== target.key)
  return datasets.filter((d) => isFed(d, target) && !others.some((f) => isFed(d, f))).length
}

interface Confirm {
  title: string
  body: ReactNode
  okText: string
  danger?: boolean
  onOk: () => Promise<unknown>
}

interface FormValues {
  label: string
  key: string
  canonical: string
  suggested: string[]
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

export default function AdminSettings() {
  const { datasets, filters, reload } = useAdminContext()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  // null: closed; 'new': Add; otherwise the filter being edited.
  const [editing, setEditing] = useState<AdminFilter | 'new' | null>(null)
  const [keyTouched, setKeyTouched] = useState(false)
  const [form] = Form.useForm<FormValues>()

  const enabledCount = filters.filter((f) => f.enabled).length

  /** Run a save, then reload; resolves true when the save itself succeeded. */
  const save = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    try {
      await work()
    } catch (e) {
      message.error(errorText(e))
      // The page may be stale (e.g. another admin added a filter); refresh so a retry can succeed.
      try {
        await reload()
      } catch {
        // The save error already shown is the one that matters.
      }
      setBusy(false)
      return false
    }
    try {
      await reload()
      message.success(SAVED)
    } catch (e) {
      message.error(`Saved, but the page could not refresh: ${errorText(e)}`)
    }
    setBusy(false)
    return true
  }

  const move = (index: number, by: -1 | 1) => {
    const keys = filters.map((f) => f.key)
    ;[keys[index], keys[index + by]] = [keys[index + by], keys[index]]
    void save(() => reorderFilters(keys))
  }

  const toggle = (f: AdminFilter, on: boolean) => {
    if (on) {
      void save(() => updateFilter(f.key, { enabled: true }))
      return
    }
    const n = orphanedBy(datasets, filters, f)
    setConfirm({
      title: `Turn off ${f.label}?`,
      okText: 'Turn off',
      danger: true,
      body: (
        <>
          <p>
            {f.label} disappears from the homepage and Tags pages. Datasets keep their mappings; turning it back on
            restores them.
          </p>
          {n > 0 && <p>{plural(n, 'dataset')} would have no main filter and move to Unannotated on the homepage.</p>}
        </>
      ),
      onOk: () => save(() => updateFilter(f.key, { enabled: false })),
    })
  }

  const openEditor = (target: AdminFilter | 'new') => {
    form.resetFields()
    if (target !== 'new') {
      form.setFieldsValue({ label: target.label, key: target.key, canonical: target.canonical, suggested: target.suggested })
    }
    setKeyTouched(false)
    setEditing(target)
  }

  const submit = async () => {
    let values: FormValues
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    const label = values.label.trim()
    const canonical = values.canonical.trim()
    const suggested = (values.suggested ?? []).map((s) => s.trim()).filter(Boolean)

    if (editing === 'new') {
      if (await save(() => addFilter({ key: values.key, label, canonical, suggested }))) setEditing(null)
      return
    }
    if (!editing) return
    // Only changed fields: the server treats an explicit null as an error, and unchanged fields are noise.
    const patch: { label?: string; canonical?: string; suggested?: string[] } = {}
    if (label !== editing.label) patch.label = label
    if (canonical !== editing.canonical) patch.canonical = canonical
    if (!sameList(suggested, editing.suggested)) patch.suggested = suggested
    if (Object.keys(patch).length === 0) {
      setEditing(null)
      return
    }
    const key = editing.key
    const run = async () => {
      if (await save(() => updateFilter(key, patch))) setEditing(null)
    }
    if (patch.canonical === undefined) {
      await run()
      return
    }
    setConfirm({
      title: 'Change canonical column?',
      okText: 'Change',
      body: (
        <p>
          Auto will use <code>{canonical}</code> instead of <code>{editing.canonical}</code> for every dataset.
        </p>
      ),
      onOk: run,
    })
  }

  const columns = [
    {
      title: 'Label',
      key: 'label',
      render: (_: unknown, f: AdminFilter) => (
        <Space orientation="vertical" size={0}>
          <Text data-label type={f.enabled ? undefined : 'secondary'}>{f.label}</Text>
          <Text type="secondary" style={{ ...MONO, fontSize: 12 }}>{f.key}</Text>
        </Space>
      ),
    },
    {
      title: 'Canonical column',
      key: 'canonical',
      render: (_: unknown, f: AdminFilter) => <code>{f.canonical}</code>,
    },
    {
      title: 'Suggested names',
      key: 'suggested',
      render: (_: unknown, f: AdminFilter) =>
        f.suggested.length ? (
          <Space size={4} wrap>
            {f.suggested.map((s) => <code key={s}>{s}</code>)}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'On',
      key: 'enabled',
      render: (_: unknown, f: AdminFilter) => {
        const last = f.enabled && enabledCount <= 1
        return (
          <Tooltip title={last ? 'At least one filter must stay on' : undefined}>
            <span style={{ display: 'inline-block' }}>
              <Switch
                aria-label={`${f.label} on`}
                checked={f.enabled}
                disabled={busy || last}
                onChange={(on) => toggle(f, on)}
              />
            </span>
          </Tooltip>
        )
      },
    },
    {
      title: '',
      key: 'actions',
      render: (_: unknown, f: AdminFilter, i: number) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<ArrowUpOutlined />}
            aria-label={`Move ${f.label} up`}
            disabled={busy || i === 0}
            onClick={() => move(i, -1)}
          />
          <Button
            size="small"
            icon={<ArrowDownOutlined />}
            aria-label={`Move ${f.label} down`}
            disabled={busy || i === filters.length - 1}
            onClick={() => move(i, 1)}
          />
          <Button size="small" aria-label={`Edit ${f.label}`} disabled={busy} onClick={() => openEditor(f)}>
            Edit
          </Button>
        </Space>
      ),
    },
  ]

  const adding = editing === 'new'

  return (
    <div>
      <Title level={4} style={{ marginTop: 0 }}>Settings</Title>
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <div>
            <Title level={5} style={{ margin: 0 }}>Main filters</Title>
            <Text type="secondary">The filters on the homepage sidebar and the Tags pages, in this order.</Text>
          </div>
          <Button icon={<PlusOutlined />} disabled={busy} onClick={() => openEditor('new')}>Add filter</Button>
        </div>
        <Table<AdminFilter> rowKey="key" size="small" pagination={false} dataSource={filters} columns={columns} />
      </Space>

      <Modal
        open={editing !== null}
        title={adding ? 'Add filter' : editing ? `Edit ${editing.label}` : ''}
        okText={adding ? 'Add' : 'Save'}
        confirmLoading={busy}
        onOk={() => void submit()}
        onCancel={() => setEditing(null)}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          name="filter"
          onValuesChange={(changed: Partial<FormValues>) => {
            if ('key' in changed) setKeyTouched(true)
            else if (adding && !keyTouched && 'label' in changed) form.setFieldsValue({ key: keyFromLabel(changed.label ?? '') })
          }}
        >
          <Form.Item name="label" label="Label" rules={[{ required: true, whitespace: true, message: 'Enter a label' }, { max: 60 }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="key"
            label="Key"
            extra={adding ? 'Used in homepage links. It cannot change later.' : 'The key cannot change.'}
            rules={adding ? [{
              validator: (_, v: string | undefined) => {
                if (!v) return Promise.reject(new Error('Enter a key'))
                if (!KEY_PATTERN.test(v)) {
                  return Promise.reject(new Error('Lowercase letters, digits and _, starting with a letter (up to 40)'))
                }
                if (RESERVED.includes(v)) return Promise.reject(new Error(`${v} is reserved`))
                if (filters.some((f) => f.key === v)) return Promise.reject(new Error(`${v} is already used`))
                return Promise.resolve()
              },
            }] : []}
          >
            <Input disabled={!adding} style={MONO} />
          </Form.Item>
          <Form.Item
            name="canonical"
            label="Canonical column"
            extra="Auto uses a column with exactly this name."
            rules={[{ required: true, whitespace: true, message: 'Enter a column name' }]}
          >
            <Input style={MONO} />
          </Form.Item>
          <Form.Item name="suggested" label="Suggested names" extra="Other column names to suggest to admins.">
            <Select mode="tags" open={false} suffixIcon={null} tokenSeparators={[',']} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={confirm !== null}
        title={confirm?.title}
        okText={confirm?.okText}
        okButtonProps={{ danger: confirm?.danger }}
        confirmLoading={busy}
        onOk={async () => {
          await confirm?.onOk()
          setConfirm(null)
        }}
        onCancel={() => setConfirm(null)}
        destroyOnHidden
      >
        {confirm?.body}
      </Modal>
    </div>
  )
}
