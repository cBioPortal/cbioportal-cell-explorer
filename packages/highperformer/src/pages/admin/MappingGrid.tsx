import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Checkbox, Input, Popover, Space, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { displayName, groupDatasets, type DatasetGroup } from './datasetGroups'
import { WARN, plural } from './statusIcons'
import { facetCoverage, matchFacets, type FacetMatches } from './tagMapping'
import type { AdminCollection, AdminDataset, FacetDefinition, ObsColumn } from './types'

const { Text } = Typography

const VALUE_PREVIEW = 40

type Row =
  | { key: string; kind: 'group'; group: DatasetGroup; children: Row[] }
  | { key: string; kind: 'dataset'; dataset: AdminDataset; collection: string | null; matches: FacetMatches | null }

function hasGapOrConflict(m: FacetMatches | null): boolean {
  return m != null && Object.values(m).some((cols) => cols.length !== 1)
}

function ColumnValues({ column }: { column: ObsColumn }) {
  const values = column.values ?? []
  const [all, setAll] = useState(false)
  const shown = all ? values : values.slice(0, VALUE_PREVIEW)
  return (
    <div style={{ maxWidth: 420 }}>
      <div style={{ marginBottom: 6 }}>
        <Text code>{column.name}</Text>{' '}
        <Text type="secondary">
          {column.dtype}
          {column.cardinality != null && ` · ${plural(column.cardinality, 'value')}`}
        </Text>
      </div>
      {values.length === 0 ? (
        <Text type="secondary">Values not recorded for this column.</Text>
      ) : (
        <div style={{ maxHeight: 240, overflow: 'auto' }}>
          {shown.map((v) => (
            <Tag key={v} style={{ marginBottom: 4 }}>{v}</Tag>
          ))}
          {values.length > VALUE_PREVIEW && !all && (
            <a onClick={() => setAll(true)}>show all ({values.length})</a>
          )}
        </div>
      )}
    </div>
  )
}

function MappingCell({ facet, columns }: { facet: FacetDefinition; columns: ObsColumn[] }) {
  if (columns.length === 0) {
    return (
      <Tooltip title={`Nothing feeds ${facet.label} (looked for ${[facet.canonical, ...facet.suggested].join(', ')})`}>
        <span aria-label={`No column for ${facet.label}`} role="img" style={{ color: WARN }}>—</span>
      </Tooltip>
    )
  }
  const [first, ...others] = columns
  const content = (
    <Space orientation="vertical" size={12}>
      {columns.map((c) => (
        <ColumnValues key={c.name} column={c} />
      ))}
    </Space>
  )
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
      <Popover content={content} trigger="click" placement="bottom">
        <a style={{ fontFamily: 'monospace', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {first.name}
        </a>
      </Popover>
      {others.length > 0 && (
        <Tooltip title={`Also matches ${others.map((c) => c.name).join(', ')}`}>
          <Tag
            color="warning"
            aria-label={`Also matches: ${others.map((c) => c.name).join(', ')}`}
            style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '16px', paddingInline: 4 }}
          >
            +{others.length}
          </Tag>
        </Tooltip>
      )}
    </span>
  )
}

interface Props {
  datasets: AdminDataset[]
  collections: AdminCollection[]
  facets: FacetDefinition[]
}

export default function MappingGrid({ datasets, collections, facets }: Props) {
  const [query, setQuery] = useState('')
  const [onlyGaps, setOnlyGaps] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const ordered = useMemo(() => [...facets].sort((a, b) => a.order - b.order), [facets])
  const coverage = useMemo(() => facetCoverage(datasets, ordered), [datasets, ordered])

  const rows: Row[] = useMemo(() => {
    const groups = groupDatasets(datasets, collections, { query, problem: null })
    return groups
      .map((g): Row => {
        const children: Row[] = g.datasets
          .map((d) => ({ key: d.id, kind: 'dataset' as const, dataset: d, collection: g.name, matches: matchFacets(d, ordered) }))
          .filter((r) => !onlyGaps || hasGapOrConflict(r.matches))
        return { key: `group:${g.id ?? 'none'}`, kind: 'group', group: g, children }
      })
      .filter((r) => r.kind === 'group' && r.children.length > 0)
  }, [datasets, collections, ordered, query, onlyGaps])

  const expandedRowKeys = rows.map((r) => r.key).filter((k) => !collapsed.has(k))
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const columns: ColumnsType<Row> = [
    {
      title: 'Dataset',
      key: 'dataset',
      width: 280,
      fixed: 'left',
      ellipsis: true,
      // Collection names run across the whole row instead of being cut at 280px.
      onCell: (r) => (r.kind === 'group' ? { colSpan: ordered.length + 1 } : {}),
      render: (_, r) => {
        if (r.kind === 'group') {
          return (
            <span>
              <strong>{r.group.name ?? 'No collection'}</strong>{' '}
              <Text type="secondary">· {plural(r.children.length, 'dataset')}</Text>
            </span>
          )
        }
        return (
          <span style={{ display: 'inline-flex', gap: 6, maxWidth: '100%', alignItems: 'baseline' }}>
            <Tooltip title={r.dataset.name} placement="topLeft">
              <Link
                to={`/admin/datasets/${r.dataset.slug}?tab=tags`}
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {displayName(r.dataset.name, r.collection)}
              </Link>
            </Tooltip>
            {r.matches == null && <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>not harvested</Text>}
          </span>
        )
      },
    },
    ...ordered.map((f) => {
      const c = coverage[f.key]
      const note = `${c.covered} of ${c.known}${c.conflicts ? ` · ${c.conflicts} ⚠` : ''}`
      const tip =
        `${c.covered} of ${c.known} harvested datasets have a column for ${f.label}` +
        (c.conflicts ? `; ${c.conflicts} have more than one` : '') +
        `. Looks for: ${[f.canonical, ...f.suggested].join(', ')}.`
      return {
        title: (
          <Tooltip title={tip}>
            <div>
              <div>{f.label}</div>
              <Text type={c.covered < c.known || c.conflicts ? 'warning' : 'secondary'} style={{ fontSize: 11, fontWeight: 400 }}>
                {note}
              </Text>
            </div>
          </Tooltip>
        ),
        key: f.key,
        width: 150,
        ellipsis: true,
        onCell: (r: Row) => (r.kind === 'group' ? { colSpan: 0 } : {}),
        render: (_: unknown, r: Row) =>
          r.kind === 'dataset' && r.matches ? <MappingCell facet={f} columns={r.matches[f.key]} /> : null,
      }
    }),
  ]

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text type="secondary">
          Which column feeds each filter. Names must match exactly; click a column to see its values.
        </Text>
        <Space wrap>
          <Checkbox checked={onlyGaps} onChange={(e) => setOnlyGaps(e.target.checked)} aria-label="Only gaps and conflicts">
            Only gaps and conflicts
          </Checkbox>
          <Input.Search
            placeholder="Search datasets"
            allowClear
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: 240 }}
          />
        </Space>
      </div>
      <Table<Row>
        rowKey="key"
        size="small"
        tableLayout="fixed"
        columns={columns}
        dataSource={rows}
        pagination={false}
        indentSize={12}
        scroll={{ x: 280 + ordered.length * 150 }}
        expandable={{ expandedRowKeys, expandRowByClick: true, onExpand: (_, r) => toggle(r.key) }}
        onRow={(r) => (r.kind === 'group' ? { style: { background: '#fafafa', cursor: 'pointer' } } : {})}
      />
    </Space>
  )
}
