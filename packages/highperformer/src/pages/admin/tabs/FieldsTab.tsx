import { useMemo, useState } from 'react'
import { Card, Checkbox, Input, Space, Table, Tag, Typography } from 'antd'
import FilterPicker from '../FilterPicker'
import { filterState, isHarvested, usedBy } from '../filterMapping'
import { DANGER, plural } from '../statusIcons'
import { otherColumns } from '../tagMapping'
import { useAdminContext } from '../useAdminData'
import type { AdminDataset, FacetDefinition, ObsColumn } from '../types'

const { Text } = Typography

const PREVIEW = 20
const BORDER = '1px solid #f0f0f0'

function Values({ values }: { values: string[] | null | undefined }) {
  const [all, setAll] = useState(false)
  if (!values || values.length === 0) return <Text type="secondary">—</Text>
  const shown = all ? values : values.slice(0, PREVIEW)
  return (
    <span>
      {shown.map((v) => (
        <Tag key={v} style={{ marginBottom: 4 }}>{v}</Tag>
      ))}
      {values.length > PREVIEW && (
        <a onClick={() => setAll((x) => !x)}>{all ? 'show fewer' : `show all (${values.length})`}</a>
      )}
    </span>
  )
}

function ColumnLine({ column }: { column: ObsColumn }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ marginBottom: 4 }}>
        <Text code>{column.name}</Text>{' '}
        <Text type="secondary" style={{ fontSize: 12 }}>
          {column.dtype}
          {column.cardinality != null && ` · ${plural(column.cardinality, 'value')}`}
        </Text>
      </div>
      <Values values={column.values} />
    </div>
  )
}

/** What feeds a filter: the effective column's values, or why nothing does. */
function FilterDetail({ dataset, facet }: { dataset: AdminDataset; facet: FacetDefinition }) {
  const { facets, filters } = useAdminContext()
  const state = filterState(dataset, facet)
  switch (state.kind) {
    case 'auto':
    case 'set':
      return <ColumnLine column={state.column} />
    case 'none':
      return <Text type="secondary">Blocked: this dataset has no {facet.label} filter.</Text>
    case 'missing': {
      const canonical = dataset.metadata?.obs_columns?.find((c) => c.name === facet.canonical)
      const other = canonical ? usedBy(dataset, facets, canonical.name, facet.key, filters) : null
      return (
        <Text type="warning">
          Choose a column.
          {canonical && (
            <>
              {' '}<Text code>{facet.canonical}</Text>{' '}
              {other ? `is used by ${other}.` : 'has no recorded values (over 100 categories or not categorical).'}
            </>
          )}
        </Text>
      )
    }
    case 'broken':
      return (
        <Text style={{ color: DANGER }}>
          Set to <Text code>{state.name}</Text>, which is missing or has no recorded values in the latest harvest.
        </Text>
      )
    default:
      return null
  }
}

/**
 * One dataset's fields: the single-dataset version of a row in the Mapping grid
 * on the Fields page, and the main place to choose which column feeds each filter.
 */
export default function FieldsTab({ dataset }: { dataset: AdminDataset }) {
  const { facets } = useAdminContext()
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)

  const ordered = useMemo(() => [...facets].sort((a, b) => a.order - b.order), [facets])
  const others = useMemo(() => otherColumns(dataset, ordered), [dataset, ordered])

  if (!isHarvested(dataset) || dataset.metadata?.obs_columns == null) return <p>Not harvested yet</p>

  const q = query.trim().toLowerCase()
  const shownOthers = others.filter(
    (c) => (!categoricalOnly || c.dtype === 'categorical') && (!q || c.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        size="small"
        title={
          <span>
            Filters{' '}
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Which column feeds each filter. Changes save immediately.
            </Text>
          </span>
        }
        styles={{ body: { padding: 0 } }}
      >
        {ordered.map((f, i) => (
          <div
            key={f.key}
            data-testid={`filter-${f.label}`}
            style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: '10px 16px', borderTop: i === 0 ? undefined : BORDER }}
          >
            <div style={{ width: 140, flexShrink: 0, paddingTop: 5 }}>
              <Text strong>{f.label}</Text>
            </div>
            <div style={{ flexShrink: 0 }}>
              <FilterPicker dataset={dataset} facet={f} />
            </div>
            <div style={{ flex: '1 1 320px', minWidth: 0, paddingTop: 5 }}>
              <FilterDetail dataset={dataset} facet={f} />
            </div>
          </div>
        ))}
      </Card>

      <Card
        size="small"
        title={`Other columns · ${shownOthers.length} of ${others.length}`}
        extra={
          <Space wrap>
            <Checkbox checked={categoricalOnly} onChange={(e) => setCategoricalOnly(e.target.checked)} aria-label="Categorical only">
              Categorical only
            </Checkbox>
            <Input.Search placeholder="Search columns" allowClear size="small" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 200 }} />
          </Space>
        }
        styles={{ body: { padding: 0 } }}
      >
        <div data-testid="other-columns">
          <Table<ObsColumn>
            size="small"
            rowKey="name"
            dataSource={shownOthers}
            pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
            columns={[
              { title: 'Column', key: 'name', width: 220, render: (_, c) => <Text code>{c.name}</Text> },
              { title: 'Type', key: 'dtype', width: 110, render: (_, c) => <Text type="secondary">{c.dtype}</Text> },
              { title: 'Values', key: 'values', render: (_, c) => <Values values={c.values} /> },
            ]}
          />
        </div>
      </Card>
    </Space>
  )
}
