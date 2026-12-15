import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Checkbox, Input, Space, Table, Typography } from 'antd'
import { listUnboundColumns } from './bindingsApi'
import { filterState } from './filterMapping'
import { mappingHref } from './MappingGrid'
import { plural } from './statusIcons'
import { nearMisses, unboundIn, type ColumnSummary, type NearMiss } from './tagMapping'
import type { AdminDataset, AdminField, UnboundColumn } from './types'

const { Text, Title } = Typography

function DatasetLinks({ datasets }: { datasets: AdminDataset[] }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 20 }}>
      {datasets.map((d) => (
        <li key={d.slug}>
          <Link to={`/admin/datasets/${d.slug}?tab=fields`}>{d.name}</Link>
        </li>
      ))}
    </ul>
  )
}

const nearMissExpandable = {
  expandRowByClick: true,
  expandedRowRender: (r: ColumnSummary) => <DatasetLinks datasets={r.datasets} />,
}

type UnboundRow = UnboundColumn & { summary: ColumnSummary }

interface Props {
  datasets: AdminDataset[]
  fields: AdminField[]
}

/** Columns that feed no field: suggested ones first, then the rest. */
export default function TagColumns({ datasets, fields }: Props) {
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)
  const [unbound, setUnbound] = useState<UnboundColumn[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // The server decides what is unbound; refetch when the datasets reload (a binding may have changed).
  useEffect(() => {
    let cancelled = false
    setError(null)
    listUnboundColumns()
      .then((cols) => { if (!cancelled) setUnbound(cols) })
      .catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)) })
    return () => { cancelled = true }
  }, [datasets])

  const misses = useMemo(() => nearMisses(datasets, fields), [datasets, fields])
  const rows: UnboundRow[] = useMemo(() => {
    const suggested = new Set(misses.map((m) => m.name))
    return (unbound ?? [])
      .filter((c) => !suggested.has(c.name))
      .map((c) => ({ ...c, summary: unboundIn(datasets, c.name) }))
  }, [unbound, misses, datasets])
  const q = query.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (!categoricalOnly || r.summary.kind === 'categorical' || r.summary.kind === 'mixed') &&
      (!q || r.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      {misses.length > 0 && (
        <div>
          <Title level={5} style={{ marginTop: 0 }}>Suggested columns</Title>
          <Text type="secondary">
            Their names suggest a field, but suggestions feed nothing until set on a dataset.
          </Text>
          <Table<NearMiss>
            style={{ marginTop: 8 }}
            size="small"
            rowKey="name"
            pagination={false}
            dataSource={misses}
            expandable={nearMissExpandable}
            columns={[
              { title: 'Column', key: 'name', render: (_, r) => <Text code>{r.name}</Text> },
              { title: 'Suggested for', key: 'field', render: (_, r) => r.fieldLabel },
              { title: 'Datasets', key: 'count', width: 100, align: 'right', render: (_, r) => r.datasets.length },
              {
                title: '',
                key: 'use',
                width: 160,
                render: (_, r) => {
                  // Only where the field has no working source: a fed field is not re-pointed in bulk.
                  const field = fields.find((f) => f.key === r.fieldKey)
                  const needing = field
                    ? r.datasets.filter((d) => ['missing', 'broken'].includes(filterState(d, field).kind))
                    : []
                  if (needing.length === 0) return null
                  return (
                    <Link
                      to={mappingHref({ field: r.fieldKey, column: r.name, datasets: needing.map((d) => d.slug) })}
                      onClick={(e) => e.stopPropagation()}
                    >
                      Use for {plural(needing.length, 'dataset')}
                    </Link>
                  )
                },
              },
            ]}
          />
        </div>
      )}
      <div>
        <Title level={5} style={{ marginTop: 0 }}>Unused columns</Title>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text type={error ? 'danger' : 'secondary'}>
            {error
              ? `Could not load unused columns: ${error}`
              : `${shown.length} of ${rows.length} columns no field uses. Click one to see which datasets have it.`}
          </Text>
          <Space wrap>
            <Checkbox checked={categoricalOnly} onChange={(e) => setCategoricalOnly(e.target.checked)} aria-label="Categorical only">
              Categorical only
            </Checkbox>
            <Input.Search placeholder="Search columns" allowClear value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 220 }} />
          </Space>
        </div>
        <Table<UnboundRow>
          style={{ marginTop: 8 }}
          size="small"
          rowKey="name"
          loading={unbound == null && error == null}
          dataSource={shown}
          pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
          expandable={{
            expandRowByClick: true,
            expandedRowRender: (r) => <DatasetLinks datasets={r.summary.datasets} />,
          }}
          columns={[
            { title: 'Column', key: 'name', render: (_, r) => <Text code>{r.name}</Text> },
            { title: 'Type', key: 'kind', width: 120, render: (_, r) => <Text type="secondary">{r.summary.kind ?? '—'}</Text> },
            { title: 'Datasets', key: 'count', width: 100, align: 'right', render: (_, r) => r.dataset_count },
          ]}
        />
      </div>
    </Space>
  )
}
