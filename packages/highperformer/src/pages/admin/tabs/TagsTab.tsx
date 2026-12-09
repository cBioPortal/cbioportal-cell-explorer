import { useState } from 'react'
import { Table, Tag } from 'antd'
import { facetLabelFor } from '../adminFormat'
import { useAdminContext } from '../useAdminData'
import type { AdminDataset, FacetDefinition } from '../types'

type ObsColumn = NonNullable<AdminDataset['metadata']>['obs_columns'][number]

const PREVIEW = 20

function facetOrder(column: string, facets: FacetDefinition[]): number {
  const facet = facets.find((f) => f.columns.includes(column))
  return facet ? facet.order : Number.POSITIVE_INFINITY
}

function Values({ values }: { values: string[] | null | undefined }) {
  const [all, setAll] = useState(false)
  if (!values || values.length === 0) return <span>—</span>
  const shown = all ? values : values.slice(0, PREVIEW)
  return (
    <>
      {shown.map((v) => <Tag key={v}>{v}</Tag>)}
      {values.length > PREVIEW && (
        <a onClick={() => setAll((x) => !x)}>
          {all ? 'show fewer' : `show all (${values.length})`}
        </a>
      )}
    </>
  )
}

export default function TagsTab({ dataset }: { dataset: AdminDataset }) {
  const { facets } = useAdminContext()
  const md = dataset.metadata
  if (md == null) return <p>Not harvested yet</p>

  const rows = [...md.obs_columns].sort((a, b) => {
    const oa = facetOrder(a.name, facets)
    const ob = facetOrder(b.name, facets)
    if (oa !== ob) return oa < ob ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return (
    <Table<ObsColumn>
      size="small"
      pagination={false}
      rowKey="name"
      dataSource={rows}
      columns={[
        { title: 'Column', dataIndex: 'name' },
        { title: 'Type', dataIndex: 'dtype' },
        { title: 'Cardinality', dataIndex: 'cardinality', render: (c) => c ?? '—' },
        { title: 'Filter', render: (_, r) => facetLabelFor(r.name, facets) ?? 'not used' },
        { title: 'Values', render: (_, r) => <Values values={r.values} /> },
      ]}
    />
  )
}
