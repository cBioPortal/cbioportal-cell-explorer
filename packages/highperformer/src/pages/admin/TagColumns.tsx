import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Checkbox, Input, Space, Table, Typography } from 'antd'
import { nearMisses, unusedColumns, type ColumnSummary, type NearMiss } from './tagMapping'
import type { AdminDataset, FacetDefinition } from './types'

const { Text, Title } = Typography

function DatasetLinks({ datasets }: { datasets: AdminDataset[] }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 20 }}>
      {datasets.map((d) => (
        <li key={d.slug}>
          <Link to={`/admin/datasets/${d.slug}?tab=tags`}>{d.name}</Link>
        </li>
      ))}
    </ul>
  )
}

const expandable = {
  expandRowByClick: true,
  expandedRowRender: (r: ColumnSummary) => <DatasetLinks datasets={r.datasets} />,
}

interface Props {
  datasets: AdminDataset[]
  facets: FacetDefinition[]
}

/** Column names that feed no filter: the candidates a mapping would choose from. */
export default function TagColumns({ datasets, facets }: Props) {
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)

  const misses = useMemo(() => nearMisses(datasets, facets), [datasets, facets])
  const unused = useMemo(() => unusedColumns(datasets, facets), [datasets, facets])
  const q = query.trim().toLowerCase()
  const shown = unused.filter(
    (c) => (!categoricalOnly || c.kind === 'categorical' || c.kind === 'mixed') && (!q || c.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      {misses.length > 0 && (
        <div>
          <Title level={5} style={{ marginTop: 0 }}>Near misses</Title>
          <Text type="secondary">
            These differ from a filter column only by case or separators, so they feed nothing today.
          </Text>
          <Table<NearMiss>
            style={{ marginTop: 8 }}
            size="small"
            rowKey="name"
            pagination={false}
            dataSource={misses}
            expandable={expandable}
            columns={[
              { title: 'Column', key: 'name', render: (_, r) => <Text code>{r.name}</Text> },
              {
                title: 'Looks like',
                key: 'target',
                render: (_, r) => (
                  <span>
                    <Text code>{r.target}</Text> <Text type="secondary">→ {r.facetLabel}</Text>
                  </span>
                ),
              },
              { title: 'Datasets', key: 'count', width: 100, align: 'right', render: (_, r) => r.datasets.length },
            ]}
          />
        </div>
      )}
      <div>
        <Title level={5} style={{ marginTop: 0 }}>Unused columns</Title>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text type="secondary">{shown.length} of {unused.length} columns. Click one to see which datasets have it.</Text>
          <Space wrap>
            <Checkbox checked={categoricalOnly} onChange={(e) => setCategoricalOnly(e.target.checked)} aria-label="Categorical only">
              Categorical only
            </Checkbox>
            <Input.Search placeholder="Search columns" allowClear value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 220 }} />
          </Space>
        </div>
        <Table<ColumnSummary>
          style={{ marginTop: 8 }}
          size="small"
          rowKey="name"
          dataSource={shown}
          pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
          expandable={expandable}
          columns={[
            { title: 'Column', key: 'name', render: (_, r) => <Text code>{r.name}</Text> },
            { title: 'Type', key: 'kind', width: 120, render: (_, r) => <Text type="secondary">{r.kind}</Text> },
            { title: 'Datasets', key: 'count', width: 100, align: 'right', render: (_, r) => r.datasets.length },
          ]}
        />
      </div>
    </Space>
  )
}
