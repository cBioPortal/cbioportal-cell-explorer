import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Modal, Select, Space, Switch, Table, Tooltip, Typography, message } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, PlusOutlined } from '@ant-design/icons'
import { addFilter, reorderFilters, setFilterEnabled } from './filtersApi'
import { errorText } from './fieldFormat'
import { homepageState, homepageText } from './homepageState'
import { mappingHref } from './MappingGrid'
import { plural } from './statusIcons'
import type { AdminDataset, AdminFilter } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

const SAVED = 'Saved · live for visitors on next page load'
const MONO = { fontFamily: 'monospace' }

/** Whether the dataset has something (a column or a constant) feeding the field. */
const isFed = (d: AdminDataset, field: string) => {
  const b = d.bindings?.find((x) => x.field === field)
  if (!b || b.state === 'none' || b.problem) return false
  return b.state === 'constant' ? b.constant != null : b.column != null
}

/** Datasets that only the given filter feeds: turning it off leaves them with no main filter. */
function orphanedBy(datasets: AdminDataset[], filters: AdminFilter[], target: AdminFilter): number {
  const others = filters.filter((f) => f.enabled && f.key !== target.key)
  return datasets.filter((d) => isFed(d, target.key) && !others.some((f) => isFed(d, f.key))).length
}

interface Confirm {
  title: string
  body: ReactNode
  okText: string
  danger?: boolean
  onOk: () => Promise<unknown>
}

/** Which fields the homepage bar filters by, in what order. Field details live on the Fields tab. */
export default function FiltersSettings() {
  const { datasets, fields, filters, reload } = useAdminContext()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState<string | undefined>()
  const navigate = useNavigate()

  const enabledCount = filters.filter((f) => f.enabled).length
  const candidates = fields.filter((f) => f.filter == null)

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
      void save(() => setFilterEnabled(f.key, true))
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
            {f.label} disappears from the homepage and the Mapping grid. Datasets keep their columns and constants;
            turning it back on restores them.
          </p>
          {n > 0 && <p>{plural(n, 'dataset')} would have no main filter and move to Unannotated on the homepage.</p>}
        </>
      ),
      onOk: () => save(() => setFilterEnabled(f.key, false)),
    })
  }

  const closeAdd = () => {
    setAdding(false)
    setPick(undefined)
  }

  const submitAdd = async () => {
    if (!pick) return
    if (await save(() => addFilter(pick))) {
      closeAdd()
      // Straight to the grid, where the new filter is fed dataset by dataset.
      navigate(mappingHref({ field: pick }))
    }
  }

  const columns = [
    {
      title: 'Field',
      key: 'label',
      render: (_: unknown, f: AdminFilter) => (
        <Space orientation="vertical" size={0}>
          <Text data-label type={f.enabled ? undefined : 'secondary'}>{f.label}</Text>
          <Text type="secondary" style={{ ...MONO, fontSize: 12 }}>{f.key}</Text>
        </Space>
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
      title: 'Homepage',
      key: 'homepage',
      render: (_: unknown, f: AdminFilter) => {
        const field = fields.find((x) => x.key === f.key)
        if (!f.enabled || !field) return <Text type="secondary">Off</Text>
        const state = homepageState(datasets, field)
        return (
          <Tooltip title="Counts every dataset; visitors see only the ones they can open.">
            <Text type={state.kind === 'shown' ? undefined : 'warning'}>{homepageText(state)}</Text>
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
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <div>
            <Title level={5} style={{ margin: 0 }}>Main filters</Title>
            <Text type="secondary">
              The fields the homepage sidebar filters by, in this order. Edit a field on the Fields tab.
            </Text>
          </div>
          <Button icon={<PlusOutlined />} disabled={busy || candidates.length === 0} onClick={() => setAdding(true)}>
            Add a field as filter
          </Button>
        </div>
        <Table<AdminFilter> rowKey="key" size="small" pagination={false} dataSource={filters} columns={columns} />
      </Space>

      <Modal
        open={adding}
        title="Add a field as filter"
        okText="Add"
        okButtonProps={{ disabled: !pick }}
        confirmLoading={busy}
        onOk={() => void submitAdd()}
        onCancel={closeAdd}
        destroyOnHidden
      >
        <Select
          style={{ width: '100%' }}
          placeholder="Choose a field"
          aria-label="Field"
          value={pick}
          onChange={setPick}
          options={candidates.map((f) => ({ value: f.key, label: f.label, title: f.label }))}
        />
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
