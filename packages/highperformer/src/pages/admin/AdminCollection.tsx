import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Descriptions, Popconfirm, Space, Spin, Table, Tooltip, Typography, message } from 'antd'
import AddDatasetModal from './AddDatasetModal'
import BackLink from './BackLink'
import CollectionModal from './CollectionModal'
import { deleteCollection } from './collectionsApi'
import { datasetColumns, type DatasetRow } from './datasetColumns'
import { NO_FILTER, asItemGroups, groupDatasets, readinessBySlug } from './datasetGroups'
import { useCoverage } from './conformanceApi'
import { enabledFilters } from './filterMapping'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

const ext = (url: string | null | undefined, label?: string | null): ReactNode =>
  url ? <a href={url} target="_blank" rel="noreferrer">{label || url}</a> : label || '—'

/** One collection: its details, its datasets, and adding a dataset to it. */
export default function AdminCollection() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { collections, datasets, fields, status, reload } = useAdminContext()
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  // Remember which collection this page shows: after a rename or delete the data
  // reloads before the address changes, and the old slug must not read as unknown.
  const shownId = useRef<string | null>(null)
  const leaving = useRef(false)
  const collection = collections.find((c) => c.slug === slug) ?? collections.find((c) => c.id === shownId.current)
  if (collection) shownId.current = collection.id
  const facets = useMemo(() => enabledFilters(fields), [fields])
  const coverage = useCoverage()
  const ready = useMemo(() => readinessBySlug(datasets, facets, coverage), [datasets, facets, coverage])

  const rows = useMemo<DatasetRow[]>(() => {
    if (!collection) return []
    const [group] = asItemGroups(groupDatasets(datasets, collections, { query: '' }).filter((g) => g.id === collection.id))
    return group ? group.items.map((item) => ({ kind: 'item', key: item.dataset.id, item, group })) : []
  }, [collection, collections, datasets, facets])

  if (!collection) {
    if (status === 'loading' || leaving.current) return <Spin />
    return (
      <Space orientation="vertical">
        <BackLink to="/admin" label="Datasets" />
        <Text>No collection {slug}</Text>
      </Space>
    )
  }

  const count = rows.length

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <BackLink to="/admin" label="Datasets" />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <Space size={12} align="baseline" wrap>
          <Title level={4} style={{ margin: 0 }}>{collection.name}</Title>
          <Text type="secondary" code copyable style={{ fontSize: 12 }}>{collection.slug}</Text>
        </Space>
        <Space>
          <Button onClick={() => setEditing(true)}>Edit</Button>
          {count ? (
            <Tooltip title="Move its datasets out first">
              <span><Button danger disabled>Delete</Button></span>
            </Tooltip>
          ) : (
            <Popconfirm
              title={`Delete ${collection.name}?`}
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() =>
                deleteCollection(collection.slug).then(
                  async () => {
                    leaving.current = true
                    navigate('/admin')
                    await reload()
                  },
                  (e: Error) => { message.error(e.message) },
                )
              }
            >
              <Button danger>Delete</Button>
            </Popconfirm>
          )}
        </Space>
      </div>
      <Card size="small" title="Details">
        <Descriptions size="small" column={1}>
          <Descriptions.Item label="Description">{collection.description || '—'}</Descriptions.Item>
          <Descriptions.Item label="Publication">{ext(collection.publication_url)}</Descriptions.Item>
          <Descriptions.Item label="Citation">{collection.publication_citation || '—'}</Descriptions.Item>
          <Descriptions.Item label="Licence">{ext(collection.license_url, collection.license_name)}</Descriptions.Item>
          <Descriptions.Item label="Source">{ext(collection.source_url)}</Descriptions.Item>
          <Descriptions.Item label="Attribution note">{collection.attribution_note || '—'}</Descriptions.Item>
        </Descriptions>
      </Card>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text strong>Datasets ({count})</Text>
        <Button type="primary" onClick={() => setAdding(true)}>Add dataset here</Button>
      </div>
      <Table<DatasetRow>
        rowKey="key"
        size="small"
        pagination={false}
        tableLayout="fixed"
        columns={datasetColumns(facets, NO_FILTER, (d) => ready.get(d.slug)!)}
        dataSource={rows}
      />
      <CollectionModal
        key={collection.id}
        collection={collection}
        open={editing}
        onClose={() => setEditing(false)}
        onSaved={(c) => { if (c.slug !== slug) navigate(`/admin/collections/${c.slug}`, { replace: true }) }}
      />
      <AddDatasetModal open={adding} onClose={() => setAdding(false)} collectionId={collection.id} />
    </Space>
  )
}
