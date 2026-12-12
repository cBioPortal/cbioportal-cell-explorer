import { Table, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { displayName, groupDatasets } from './datasetGroups'
import { datasetsBySource } from './datasourceSummary'
import { plural, rolesText } from './statusIcons'
import type { AdminCollection, AdminDataset, AdminDatasource } from './types'
import { useAdminContext } from './useAdminData'

const { Text, Title } = Typography
const DASH = '—'

// A datasource's datasets: one foldable row per collection, its datasets nested under it.
type DatasetRow =
  | { key: string; kind: 'heading'; label: string; children: DatasetRow[] }
  | { key: string; kind: 'dataset'; dataset: AdminDataset; collection: string | null }

const datasetColumns: ColumnsType<DatasetRow> = [
  {
    title: 'Dataset',
    key: 'name',
    onCell: (r) => (r.kind === 'heading' ? { colSpan: 2 } : {}),
    render: (_, r) =>
      r.kind === 'heading' ? (
        <Text strong data-testid="collection-heading">{r.label}</Text>
      ) : (
        <Link to={`/admin/datasets/${r.dataset.slug}`}>{displayName(r.dataset.name, r.collection)}</Link>
      ),
  },
  {
    title: 'Access',
    key: 'access',
    onCell: (r) => (r.kind === 'heading' ? { colSpan: 0 } : {}),
    render: (_, r) =>
      r.kind === 'dataset' ? (r.dataset.is_public ? 'Public' : `Private · ${rolesText(r.dataset)}`) : null,
  },
]

function DatasetGroups({ datasets, collections }: { datasets: AdminDataset[]; collections: AdminCollection[] }) {
  // Collections start open, as on the Datasets page; clicking a heading folds it.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const rows: DatasetRow[] = groupDatasets(datasets, collections, { query: '', problem: null }, []).map((g) => ({
    key: `heading:${g.id ?? 'none'}`,
    kind: 'heading',
    label: `${g.name ?? 'No collection'} · ${plural(g.datasets.length, 'dataset')}`,
    children: g.datasets.map((d) => ({ key: d.id, kind: 'dataset', dataset: d, collection: g.name })),
  }))
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <Table<DatasetRow>
      rowKey="key"
      size="small"
      pagination={false}
      columns={datasetColumns}
      dataSource={rows}
      indentSize={12}
      expandable={{
        expandedRowKeys: rows.map((r) => r.key).filter((k) => !collapsed.has(k)),
        expandRowByClick: true,
        onExpand: (_, r) => toggle(r.key),
      }}
      onRow={(r) => (r.kind === 'heading' ? { style: { background: '#fafafa', cursor: 'pointer' } } : {})}
      locale={{ emptyText: 'No datasets' }}
      style={{ marginTop: 8 }}
    />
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
