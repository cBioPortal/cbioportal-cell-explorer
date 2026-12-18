import { useState, type ReactNode } from 'react'
import { Button, Form, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { createField, updateField } from './fieldsApi'
import { KEY_PATTERN, RESERVED_KEYS, errorText, keyFromLabel } from './fieldFormat'
import type { AdminField } from './types'
import { useAdminContext } from './useAdminData'
import HelpHeading from './HelpHeading'
import SchemaWord from './SchemaWord'

const { Text, Title } = Typography

const SAVED = 'Saved · live for visitors on next page load'
const MONO = { fontFamily: 'monospace' }

interface FormValues {
  label: string
  key: string
  canonical: string
  suggested: string[]
  description: string
}

interface Confirm {
  title: string
  body: ReactNode
  okText: string
  onOk: () => Promise<unknown>
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Every field the catalogue knows, with the one extra a filter adds: its place in the homepage bar. */
export default function FieldsList() {
  const { fields, reload } = useAdminContext()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  // null: closed; 'new': Add; otherwise the field being edited.
  const [editing, setEditing] = useState<AdminField | 'new' | null>(null)
  const [keyTouched, setKeyTouched] = useState(false)
  const [form] = Form.useForm<FormValues>()


  /** Run a save, then reload; resolves true when the save itself succeeded. */
  const save = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true)
    try {
      await work()
    } catch (e) {
      message.error(errorText(e))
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

  const openEditor = (target: AdminField | 'new') => {
    form.resetFields()
    if (target !== 'new') {
      form.setFieldsValue({
        label: target.label,
        key: target.key,
        canonical: target.canonical,
        suggested: target.suggested,
        description: target.description ?? '',
      })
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
    const description = (values.description ?? '').trim()

    if (editing === 'new') {
      const body = { key: values.key, label, canonical, suggested, ...(description ? { description } : {}) }
      if (await save(() => createField(body))) setEditing(null)
      return
    }
    if (!editing) return
    // Only changed values: the server treats an explicit null as an error, and unchanged values are noise.
    const patch: { label?: string; canonical?: string; suggested?: string[]; description?: string } = {}
    if (label !== editing.label) patch.label = label
    if (canonical !== editing.canonical) patch.canonical = canonical
    if (!sameList(suggested, editing.suggested)) patch.suggested = suggested
    if (description !== (editing.description ?? '')) patch.description = description
    if (Object.keys(patch).length === 0) {
      setEditing(null)
      return
    }
    const key = editing.key
    const run = async () => {
      if (await save(() => updateField(key, patch))) setEditing(null)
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
      render: (_: unknown, f: AdminField) => (
        <Space orientation="vertical" size={0}>
          <Text data-label>{f.label}</Text>
          <Text type="secondary" style={{ ...MONO, fontSize: 12 }}>{f.key}</Text>
        </Space>
      ),
    },
    {
      title: <HelpHeading label="Kind" help="Built-in fields come with Cell Explorer. Custom fields are added by administrators." />,
      key: 'kind',
      render: (_: unknown, f: AdminField) => <Tag color={f.kind === 'schema' ? 'blue' : 'purple'}>{f.kind === 'schema' ? 'built-in' : f.kind}</Tag>,
    },
    {
      title: (
        <HelpHeading
          label="Canonical column"
          help="A dataset column with exactly this name is assigned to the field automatically."
        />
      ),
      key: 'canonical',
      render: (_: unknown, f: AdminField) => <code>{f.canonical}</code>,
    },
    {
      title: (
        <HelpHeading
          label="Suggested names"
          help="Other column names that often hold this field. They are listed first when choosing a column, but are never assigned automatically."
        />
      ),
      key: 'suggested',
      render: (_: unknown, f: AdminField) =>
        f.suggested.length ? (
          <Space size={4} wrap>
            {f.suggested.map((s) => <code key={s}>{s}</code>)}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Ontology',
      key: 'ontology',
      render: (_: unknown, f: AdminField) =>
        f.kind === 'schema' && f.ontologies.length ? (
          <Space orientation="vertical" size={0}>
            <Text>{f.ontologies.join(', ')}</Text>
            {f.release && <Text type="secondary" style={{ fontSize: 12 }}>{f.release}</Text>}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: '',
      key: 'actions',
      render: (_: unknown, f: AdminField) => (
        <Button size="small" aria-label={`Edit ${f.label}`} disabled={busy} onClick={() => openEditor(f)}>
          Edit
        </Button>
      ),
    },
  ]

  const adding = editing === 'new'

  return (
    <div>
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <div>
            <Title level={5} style={{ margin: 0 }}>Fields</Title>
            <Text type="secondary">
              The fields of the Cell Explorer <SchemaWord />. Each dataset maps its columns onto these fields on its Field mapping tab.
            </Text>
          </div>
          <Button icon={<PlusOutlined />} disabled={busy} onClick={() => openEditor('new')}>Add custom field</Button>
        </div>
        <Table<AdminField> rowKey="key" size="small" pagination={false} dataSource={fields} columns={columns} />
      </Space>

      <Modal
        open={editing !== null}
        title={adding ? 'Add custom field' : editing ? `Edit ${editing.label}` : ''}
        okText={adding ? 'Add' : 'Save'}
        confirmLoading={busy}
        onOk={() => void submit()}
        onCancel={() => setEditing(null)}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          name="field"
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
                if (RESERVED_KEYS.includes(v)) return Promise.reject(new Error(`${v} is reserved`))
                if (fields.some((f) => f.key === v)) return Promise.reject(new Error(`${v} is already used`))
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
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={confirm !== null}
        title={confirm?.title}
        okText={confirm?.okText}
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
