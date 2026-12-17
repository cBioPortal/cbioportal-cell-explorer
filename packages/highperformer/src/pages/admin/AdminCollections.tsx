import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Popconfirm, Space, Table, Tooltip, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import CollectionModal from './CollectionModal'
import { deleteCollection } from './collectionsApi'
import type { AdminCollection } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography

/** Add, edit and delete collections; only empty ones can be deleted. */
export default function AdminCollections() {
  const { collections, datasets, reload, status } = useAdminContext()
  // undefined: closed; null: adding; a collection: editing it.
  const [editing, setEditing] = useState<AdminCollection | null | undefined>(undefined)
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of datasets) if (d.collection_id) m.set(d.collection_id, (m.get(d.collection_id) ?? 0) + 1)
    return m
  }, [datasets])

  const columns: ColumnsType<AdminCollection> = [
    { title: 'Name', key: 'name', render: (_, c) => <Link to={`/admin?q=${encodeURIComponent(c.name)}`}>{c.name}</Link> },
    { title: 'Slug', key: 'slug', render: (_, c) => <Text code>{c.slug}</Text> },
    { title: 'Datasets', key: 'datasets', align: 'right', render: (_, c) => counts.get(c.id) ?? 0 },
    { title: 'Licence', key: 'license', render: (_, c) => c.license_name ?? '—' },
    {
      title: '',
      key: 'actions',
      render: (_, c) => (
        <Space size={4}>
          <Button size="small" onClick={() => setEditing(c)}>Edit</Button>
          {counts.get(c.id) ? (
            <Tooltip title="Move its datasets out first">
              <span><Button size="small" danger disabled>Delete</Button></span>
            </Tooltip>
          ) : (
            <Popconfirm
              title={`Delete ${c.name}?`}
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => deleteCollection(c.slug).then(reload, (e: Error) => { message.error(e.message) })}
            >
              <Button size="small" danger>Delete</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={4} style={{ marginTop: 0 }}>Collections</Title>
        <Button type="primary" onClick={() => setEditing(null)}>Add collection</Button>
      </div>
      <CollectionModal key={editing?.id ?? 'new'} collection={editing ?? undefined} open={editing !== undefined} onClose={() => setEditing(undefined)} />
      <Table<AdminCollection> rowKey="id" size="small" pagination={false} columns={columns} dataSource={collections} loading={status === 'loading'} />
    </div>
  )
}
