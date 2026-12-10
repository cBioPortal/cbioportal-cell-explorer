import { useMemo, useState } from 'react'
import { Card, Checkbox, Input, Space, Table, Tag, Typography } from 'antd'
import { plural } from '../statusIcons'
import { datasetNearMisses, matchFacets, otherColumns } from '../tagMapping'
import { useAdminContext } from '../useAdminData'
import type { AdminDataset, ObsColumn } from '../types'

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

function ColumnLine({ column, note, tone }: { column: ObsColumn; note?: string; tone?: 'warning' }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ marginBottom: 4 }}>
        {note && (
          <Text type={tone} style={{ fontSize: 12, marginRight: 6 }}>
            {note}
          </Text>
        )}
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

/**
 * One dataset's tags: the single-dataset version of a row in the Mapping grid
 * on the Tags page. The Filters list is where a per-dataset mapping would be
 * chosen once filters stop relying on exact column names.
 */
export default function TagsTab({ dataset }: { dataset: AdminDataset }) {
  const { facets } = useAdminContext()
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)

  const ordered = useMemo(() => [...facets].sort((a, b) => a.order - b.order), [facets])
  const matches = useMemo(() => matchFacets(dataset, ordered), [dataset, ordered])
  const misses = useMemo(() => datasetNearMisses(dataset, ordered), [dataset, ordered])
  const others = useMemo(() => otherColumns(dataset, ordered), [dataset, ordered])

  if (matches == null) return <p>Not harvested yet</p>

  const q = query.trim().toLowerCase()
  const shownOthers = others.filter(
    (c) => (!categoricalOnly || c.dtype === 'categorical') && (!q || c.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small" title="Filters" styles={{ body: { padding: 0 } }}>
        {ordered.map((f, i) => {
          const [first, ...rest] = matches[f.key]
          return (
            <div
              key={f.key}
              data-testid={`filter-${f.label}`}
              style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: '10px 16px', borderTop: i === 0 ? undefined : BORDER }}
            >
              <div style={{ width: 140, flexShrink: 0 }}>
                <Text strong>{f.label}</Text>
              </div>
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                {first ? (
                  <ColumnLine column={first} />
                ) : (
                  <Text type="warning">Nothing feeds this (looked for {[f.canonical, ...f.suggested].join(', ')})</Text>
                )}
                {rest.map((c) => (
                  <ColumnLine key={c.name} column={c} note="also matches" tone="warning" />
                ))}
                {(misses[f.key] ?? []).map((c) => (
                  <ColumnLine key={c.name} column={c} note="also present, not matched (differs only by case or separators):" />
                ))}
              </div>
            </div>
          )
        })}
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
