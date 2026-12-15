import { Button, Popconfirm, Space, Table, Tooltip, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CollectionGroupedTable, { type GroupedRow } from './CollectionGroupedTable'
import { asItemGroups, displayName, groupDatasets, type DatasetItemGroup } from './datasetGroups'
import DatasourceModal from './DatasourceModal'
import { deleteDatasource } from './datasourcesApi'
import { datasetsBySource } from './datasourceSummary'
import { plural, rolesText } from './statusIcons'
import type { AdminCollection, AdminDataset, AdminDatasource } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography
const DASH = '—'

// A datasource's datasets: one foldable row per collection, its datasets nested under it.
type DatasetRow = GroupedRow<DatasetItemGroup['items'][number], DatasetItemGroup>

const datasetColumns: ColumnsType<DatasetRow> = [
  {
    title: 'Dataset',
    key: 'name',
    // Heading rows show the default collection heading across both columns.
    onCell: (r) => (r.kind === 'heading' ? { colSpan: 2 } : {}),
    render: (_, r) =>
      r.kind === 'item' ? (
        <Link to={`/admin/datasets/${r.item.dataset.slug}`}>{displayName(r.item.dataset.name, r.group.name)}</Link>
      ) : null,
  },
  {
    title: 'Access',
    key: 'access',
    onCell: (r) => (r.kind === 'heading' ? { colSpan: 0 } : {}),
    render: (_, r) =>
      r.kind === 'item' ? (r.item.dataset.is_public ? 'Public' : `Private · ${rolesText(r.item.dataset)}`) : null,
  },
]

function DatasetGroups({ datasets, collections }: { datasets: AdminDataset[]; collections: AdminCollection[] }) {
  const groups = asItemGroups(groupDatasets(datasets, collections, { query: '', problem: null }, []))
  return (
    <div style={{ marginTop: 8 }}>
      <CollectionGroupedTable groups={groups} columns={datasetColumns} emptyText="No datasets" />
    </div>
  )
}

const url = (value: string | null) =>
  value ? <Text copyable style={{ wordBreak: 'break-all' }}>{value}</Text> : DASH

export default function AdminDatasources() {
  const { datasources, datasets, collections, reload } = useAdminContext()
  // undefined: closed; null: adding; a datasource: editing it.
  const [editing, setEditing] = useState<AdminDatasource | null | undefined>(undefined)
  const [params] = useSearchParams()
  const open = params.get('open')
  const [expanded, setExpanded] = useState<string[]>(() => (open ? [open] : []))
  const bySource = useMemo(() => datasetsBySource(datasets), [datasets])

  // Arriving from a dataset's "Datasource" link: bring that row into view.
  useEffect(() => {
    if (open) document.querySelector(`[data-row-key="${CSS.escape(open)}"]`)?.scrollIntoView?.({ block: 'center' })
  }, [open])

  const columns: ColumnsType<AdminDatasource> = [
    { title: 'Name', key: 'name', render: (_, s) => <Text strong>{s.name}</Text> },
    {
      title: 'Type',
      key: 'type',
      render: (_, s) => (
        <Tooltip title={s.type_description}>
          <Text code>{s.type}</Text>
        </Tooltip>
      ),
    },
    { title: 'Public URL', key: 'base_url', render: (_, s) => url(s.base_url) },
    { title: 'Internal URL', key: 'internal_base_url', render: (_, s) => url(s.internal_base_url) },
    { title: 'Credential ref', key: 'credential_ref', render: (_, s) => s.credential_ref ?? DASH },
    { title: 'Datasets', key: 'datasets', align: 'right', render: (_, s) => bySource.get(s.id)?.length ?? 0 },
    {
      title: '',
      key: 'actions',
      render: (_, s) => {
        const used = bySource.get(s.id)?.length ?? 0
        return (
          // Buttons here must not fold the row open.
          <Space size={4} onClick={(e) => e.stopPropagation()}>
            <Button size="small" onClick={() => setEditing(s)}>Edit</Button>
            {used ? (
              <Tooltip title={`Used by ${plural(used, 'dataset')}`}>
                <span><Button size="small" danger disabled>Delete</Button></span>
              </Tooltip>
            ) : (
              <Popconfirm
                title={`Delete ${s.name}?`}
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={() =>
                  deleteDatasource(s.id).then(reload, (e: Error) => {
                    message.error(e.message)
                  })
                }
              >
                <Button size="small" danger>Delete</Button>
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={4} style={{ marginTop: 0 }}>Datasources</Title>
        <Button type="primary" onClick={() => setEditing(null)}>Add datasource</Button>
      </div>
      <DatasourceModal
        key={editing?.id ?? 'new'}
        datasource={editing ?? undefined}
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
      />
      <Table<AdminDatasource>
        rowKey="id"
        size="small"
        pagination={false}
        columns={columns}
        dataSource={datasources}
        expandable={{
          expandedRowKeys: expanded,
          onExpandedRowsChange: (keys) => setExpanded(keys as string[]),
          expandRowByClick: true,
          expandedRowRender: (s) => (
            <div>
              <Text type="secondary">{s.type_description}</Text>
              <DatasetGroups datasets={bySource.get(s.id) ?? []} collections={collections} />
            </div>
          ),
        }}
      />
    </div>
  )
}
