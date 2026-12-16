import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Form, Input, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd'
import { harvestState, relativeTime } from '../adminFormat'
import { addStore, deleteStore, refreshStore, type AdminStore, type StoreResult } from '../storesApi'
import StoreComparePanel from '../StoreComparePanel'
import { makeLiveWarnings } from '../versions'
import InactiveStoreActions from '../InactiveStoreActions'
import type { AdminDataset, AdminDatasource, AdminField } from '../types'

const { Text } = Typography

interface Props {
  slug: string
  stores: AdminStore[]
  /** The dataset as the live store describes it, for the Make live warnings. */
  dataset?: AdminDataset
  datasources: AdminDatasource[]
  /** Called after any change so the caller reloads the stores. */
  onChanged: () => void
  /** Called when a row is clicked, to select that store in the page-wide selector. */
  onSelect?: (storeId: string) => void
  /** The store the page shows; when it isn't live, it is compared with the live one. */
  selected?: AdminStore
  fields?: AdminField[]
  onActivated?: () => void
}


/** Live first, then newest. */
function ordered(stores: AdminStore[]): AdminStore[] {
  return [...stores].sort(
    (a, b) => Number(b.is_active) - Number(a.is_active) || b.created_at.localeCompare(a.created_at),
  )
}

function HarvestCell({ store }: { store: AdminStore }) {
  const h = harvestState(store.metadata)
  if (h.kind === 'ok') return <Text type="success">ok</Text>
  if (h.kind === 'error') return <Text type="danger">error{h.error ? `: ${h.error}` : ''}</Text>
  return <Text type="secondary">never harvested</Text>
}

function ExplorableCell({ store }: { store: AdminStore }) {
  if (store.explorable_problems.length === 0) return <Text type="success">✓</Text>
  return (
    <ul style={{ margin: 0, paddingLeft: 16 }}>
      {store.explorable_problems.map((p) => (
        <li key={p}>
          <Text type="danger">{p}</Text>
        </li>
      ))}
    </ul>
  )
}

export default function StoresTab({ slug, stores, dataset, datasources, onChanged, onSelect, selected, fields, onActivated }: Props) {
  const rows = useMemo(() => ordered(stores), [stores])
  const activeStore = rows.find((s) => s.is_active)
  const defaultSource = activeStore?.datasource_id ?? datasources[0]?.id
  const [datasourceId, setDatasourceId] = useState<string | undefined>(defaultSource)
  const [path, setPath] = useState('')
  const [label, setLabel] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  // The default follows the active store until the user picks one.
  const [picked, setPicked] = useState(false)
  useEffect(() => {
    if (!picked) setDatasourceId(defaultSource)
  }, [defaultSource, picked])

  const sourceName = (id: string) => datasources.find((d) => d.id === id)?.name ?? id

  const run = async (id: string, action: () => Promise<StoreResult<unknown>>) => {
    setBusy(id)
    setError(null)
    const r = await action()
    setBusy(null)
    if ('error' in r) setError(r.error)
    else onChanged()
  }

  const submit = async () => {
    if (!datasourceId || !path.trim()) return
    setAdding(true)
    setError(null)
    const r = await addStore(slug, { datasource_id: datasourceId, path: path.trim(), label: label.trim() || null })
    setAdding(false)
    if ('error' in r) {
      setError(r.error)
      return
    }
    setPath('')
    setLabel('')
    onChanged()
  }

  return (
    <div data-testid="stores-tab">
      {selected && !selected.is_active && activeStore && fields && (
        <StoreComparePanel active={activeStore} candidate={selected} fields={fields} />
      )}
      {error && <Alert type="error" showIcon title={error} closable={{ onClose: () => setError(null) }} style={{ marginBottom: 12 }} />}
      <Table<AdminStore>
        size="small"
        rowKey="id"
        pagination={false}
        dataSource={rows}
        onRow={(s) => ({ onClick: () => onSelect?.(s.id), style: onSelect ? { cursor: 'pointer' } : undefined })}
        columns={[
          {
            title: 'Version',
            key: 'version',
            render: (_, s) => (
              <Space size={6}>
                {s.version}
                {s.is_active && <Tag color="green" style={{ marginInlineEnd: 0 }}>Live</Tag>}
              </Space>
            ),
          },
          { title: 'Label', key: 'label', render: (_, s) => s.label ?? '—' },
          {
            title: 'Path',
            key: 'path',
            render: (_, s) => (
              <Space orientation="vertical" size={0}>
                <Text copyable code style={{ fontSize: 12 }}>{s.path}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>{sourceName(s.datasource_id)}</Text>
              </Space>
            ),
          },
          { title: 'Created', key: 'created', render: (_, s) => relativeTime(s.created_at) },
          {
            title: 'Last live',
            key: 'last_live',
            render: (_, s) => (s.is_active ? 'Now' : s.last_live_at ? relativeTime(s.last_live_at) : '—'),
          },
          { title: 'Harvest', key: 'harvest', render: (_, s) => <HarvestCell store={s} /> },
          { title: 'Opens in viewer', key: 'explorable', render: (_, s) => <ExplorableCell store={s} /> },
          {
            title: '',
            key: 'actions',
            render: (_, s) => (
              <Space size={4} onClick={(e) => e.stopPropagation()}>
                <Button size="small" loading={busy === s.id} onClick={() => run(s.id, () => refreshStore(slug, s.id))}>
                  Refresh
                </Button>
                {!s.is_active && onActivated && (
                  <InactiveStoreActions
                    slug={slug}
                    store={s}
                    checks={dataset && fields ? makeLiveWarnings(dataset, s, fields) : []}
                    liveVersion={activeStore?.version}
                    onActivated={onActivated}
                  />
                )}
                {!s.is_active && (
                  <Popconfirm
                    title={`Delete version ${s.version}?`}
                    description="Its metadata is removed. The Zarr files are untouched."
                    onConfirm={() => run(s.id, () => deleteStore(slug, s.id))}
                  >
                    <Button size="small" danger>
                      Delete
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Form layout="inline" style={{ marginTop: 16, rowGap: 8 }} onFinish={submit}>
        <Form.Item label="Datasource">
          <Select
            style={{ minWidth: 160 }}
            aria-label="Datasource"
            value={datasourceId}
            onChange={(v) => {
              setPicked(true)
              setDatasourceId(v)
            }}
            options={datasources.map((d) => ({ value: d.id, label: d.name }))}
          />
        </Form.Item>
        <Form.Item label="Path" htmlFor="store-path">
          <Input id="store-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="group/dataset.zarr" />
        </Form.Item>
        <Form.Item label="Label" htmlFor="store-label">
          <Input id="store-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="optional" />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={adding} disabled={!datasourceId || !path.trim()}>
            Add store
          </Button>
        </Form.Item>
      </Form>
    </div>
  )
}
