import { Table, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CollectionGroupedTable, { type GroupedRow } from './CollectionGroupedTable'
import { asItemGroups, displayName, groupDatasets, type DatasetItemGroup } from './datasetGroups'
import { datasetsBySource } from './datasourceSummary'
import { rolesText } from './statusIcons'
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
  const { datasources, datasets, collections } = useAdminContext()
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
  ]

  return (
    <div>
      <Title level={4} style={{ marginTop: 0 }}>Datasources</Title>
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
