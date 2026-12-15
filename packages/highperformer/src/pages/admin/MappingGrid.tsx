import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Button, Checkbox, Input, Popover, Segmented, Space, Table, Tag, Tooltip, Typography, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { displayName, groupDatasets, type DatasetGroup } from './datasetGroups'
import { setBinding } from './bindingsApi'
import BindingPicker from './BindingPicker'
import { bindingFor, enabledFilters, filterCoverage, filterState, needsAttention, type FilterCoverage, type FilterState } from './filterMapping'
import { DANGER, WARN, plural } from './statusIcons'
import { useAdminContext } from './useAdminData'
import type { AdminCollection, AdminDataset, AdminField, ObsColumn } from './types'

const { Text } = Typography

const VALUE_PREVIEW = 40

type Row =
  | { key: string; kind: 'group'; group: DatasetGroup; children: Row[] }
  | { key: string; kind: 'dataset'; dataset: AdminDataset; collection: string | null }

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

const MONO = { fontFamily: 'monospace', fontSize: 12 } as const
const CLIP = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const
const SET_BLUE = '#1677ff'

/** How a cell reads at a glance; the popover holds the detail. */
function CellFace({ facet, state }: { facet: AdminField; state: FilterState }) {
  switch (state.kind) {
    case 'auto':
      return <Text type="secondary" style={{ ...MONO, ...CLIP }}>{state.column.name}</Text>
    case 'set':
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
          <span style={{ ...MONO, ...CLIP, fontWeight: 600, color: SET_BLUE }}>{state.column.name}</span>
          <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 10, lineHeight: '14px', paddingInline: 3 }}>set</Tag>
        </span>
      )
    case 'constant':
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
          <span style={{ ...CLIP, fontWeight: 600 }}>{state.value}</span>
          <Tag color="gold" style={{ marginInlineEnd: 0, fontSize: 10, lineHeight: '14px', paddingInline: 3 }}>constant</Tag>
        </span>
      )
    case 'none':
      return <Text type="secondary" italic>blocked</Text>
    case 'missing':
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
          <span aria-label={`No column for ${facet.label}`} role="img" style={{ color: WARN }}>—</span>
          {state.suggestion && (
            <Text type="secondary" style={{ ...MONO, ...CLIP }}>💡{state.suggestion.name}</Text>
          )}
        </span>
      )
    case 'broken':
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%', color: DANGER }}>
          <span style={{ ...MONO, ...CLIP }}>{state.name}</span>
          <span>✕</span>
        </span>
      )
    default:
      return null
  }
}

function MappingCell({ dataset, facet }: { dataset: AdminDataset; facet: AdminField }) {
  const { reload } = useAdminContext()
  const state = filterState(dataset, facet)
  const binding = bindingFor(dataset, facet.key)
  if (state.kind === 'unknown' || !binding) return null
  const column = state.kind === 'auto' || state.kind === 'set' ? state.column : null
  const content = (
    <Space orientation="vertical" size={12} style={{ maxWidth: 440 }}>
      <BindingPicker dataset={dataset} field={facet} binding={binding} onSaved={() => reload()} />
      {column && <ColumnValues column={column} />}
      <Link to={`/admin/datasets/${dataset.slug}?tab=fields`}>Open dataset →</Link>
    </Space>
  )
  return (
    <Popover content={content} title={facet.label} trigger="click" placement="bottom">
      <a style={{ display: 'inline-flex', maxWidth: '100%', color: 'inherit' }}>
        <CellFace facet={facet} state={state} />
      </a>
    </Popover>
  )
}

/** "75 of 77 · 19 set · 1 broken" (zero counts left out). */
function coverageNote(c: FilterCoverage): string {
  const extra = [
    c.set ? `${c.set} set` : null,
    c.none ? `${c.none} blocked` : null,
    c.broken ? `${c.broken} broken` : null,
  ].filter(Boolean)
  return [`${c.fed} of ${c.known}`, ...extra].join(' · ')
}

function coverageTip(c: FilterCoverage, f: AdminField): string {
  const parts = [
    c.set ? `${c.set} set by hand (a column or a constant)` : null,
    c.none ? `${c.none} blocked` : null,
    c.broken ? `${c.broken} set to a column that is missing or has no values` : null,
  ].filter(Boolean)
  return (
    `${c.fed} of ${c.known} harvested datasets have values for ${f.label}` +
    (parts.length ? `; ${parts.join('; ')}` : '') +
    `. Auto uses the column named ${f.canonical}.`
  )
}

interface Props {
  datasets: AdminDataset[]
  collections: AdminCollection[]
  /** Every field; the grid has a column per turned-on filter. */
  fields: AdminField[]
}

/** Link to the Mapping grid on one field, optionally applying a column to some datasets. */
export function mappingHref({ field, column, datasets }: { field?: string; column?: string; datasets?: string[] } = {}): string {
  const p = new URLSearchParams({ tab: 'mapping' })
  if (field) p.set('field', field)
  if (column) p.set('column', column)
  if (datasets?.length) p.set('datasets', datasets.join(','))
  return `/admin/fields?${p.toString()}`
}

export default function MappingGrid({ datasets, collections, fields }: Props) {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [onlyAttention, setOnlyAttention] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const filters = useMemo(() => enabledFilters(fields), [fields])
  const only = fields.find((f) => f.key === params.get('field'))
  const showAll = params.get('show') === 'all'
  // One field (from a link), every field (filters first), or the turned-on filters.
  const ordered = useMemo(() => {
    if (only) return [only]
    if (!showAll) return filters
    const rest = fields.filter((f) => !filters.includes(f)).sort((a, b) => a.label.localeCompare(b.label))
    return [...filters, ...rest]
  }, [only, showAll, filters, fields])
  const coverage = useMemo(() => filterCoverage(datasets, ordered), [datasets, ordered])
  const { reload } = useAdminContext()

  // Apply mode (from Columns → "Use for N datasets"): one field, one column, the named datasets.
  const applyColumn = params.get('column')
  const applySlugs = useMemo(() => (params.get('datasets') ?? '').split(',').filter(Boolean), [params])
  const applying = only != null && applyColumn != null && applySlugs.length > 0
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [failures, setFailures] = useState<string[]>([])

  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value == null) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  const rows: Row[] = useMemo(() => {
    const groups = groupDatasets(datasets, collections, { query, problem: null }, filters)
    return groups
      .map((g): Row => {
        const children: Row[] = g.datasets
          .filter((d) => !applying || applySlugs.includes(d.slug))
          .filter((d) => !onlyAttention || needsAttention(d, ordered))
          .map((d) => ({ key: d.id, kind: 'dataset' as const, dataset: d, collection: g.name }))
        return { key: `group:${g.id ?? 'none'}`, kind: 'group', group: g, children }
      })
      .filter((r) => r.kind === 'group' && r.children.length > 0)
  }, [datasets, collections, filters, ordered, query, onlyAttention, applying, applySlugs])

  // Apply writes only to rows on screen: a search or "Only needs attention" hides the rest.
  const ticked = applying
    ? rows.flatMap((r) => (r.kind === 'group' ? r.children : [])).flatMap((c) => (c.kind === 'dataset' && !unticked.has(c.dataset.slug) ? [c.dataset] : []))
    : []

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
      onCell: (r) => (r.kind === 'group' ? { colSpan: ordered.length + 1 + (applying ? 1 : 0) } : {}),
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
                to={`/admin/datasets/${r.dataset.slug}?tab=fields`}
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {displayName(r.dataset.name, r.collection)}
              </Link>
            </Tooltip>
            {r.dataset.metadata?.obs_columns == null && <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>not harvested</Text>}
          </span>
        )
      },
    },
    ...(applying
      ? [
          {
            title: 'Apply',
            key: 'apply',
            width: 64,
            onCell: (r: Row) => (r.kind === 'group' ? { colSpan: 0 } : {}),
            render: (_: unknown, r: Row) =>
              r.kind === 'dataset' ? (
                <Checkbox
                  aria-label={`Include ${r.dataset.name}`}
                  checked={!unticked.has(r.dataset.slug)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    setUnticked((prev) => {
                      const next = new Set(prev)
                      if (e.target.checked) next.delete(r.dataset.slug)
                      else next.add(r.dataset.slug)
                      return next
                    })
                  }
                />
              ) : null,
          },
        ]
      : []),
    ...ordered.map((f) => {
      const c = coverage[f.key]
      // Blocked is a choice, not a gap: only missing or broken datasets warn.
      const attention = c.fed + c.none < c.known
      return {
        title: (
          <Tooltip title={coverageTip(c, f)}>
            <div>
              <div>{f.label}</div>
              <Text type={attention ? 'warning' : 'secondary'} style={{ fontSize: 11, fontWeight: 400 }}>
                {coverageNote(c)}
              </Text>
            </div>
          </Tooltip>
        ),
        key: f.key,
        width: 150,
        ellipsis: true,
        onCell: (r: Row) => (r.kind === 'group' ? { colSpan: 0 } : {}),
        render: (_: unknown, r: Row) =>
          r.kind === 'dataset' ? <MappingCell dataset={r.dataset} facet={f} /> : null,
      }
    }),
  ]

  /** Set the column on each ticked dataset in turn; failures are named, saved ones leave the list. */
  const apply = async () => {
    if (!only || !applyColumn) return
    setBusy(true)
    const failed: string[] = []
    const saved = new Set<string>()
    for (const d of ticked) {
      try {
        await setBinding(d.slug, only.key, { state: 'column', column: applyColumn })
        saved.add(d.slug)
      } catch (e) {
        failed.push(`${d.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    try {
      await reload()
    } catch (e) {
      failed.push(`Saved, but the page could not refresh: ${e instanceof Error ? e.message : String(e)}`)
    }
    if (failed.length < ticked.length) message.success('Saved · live for visitors on next page load')
    setFailures(failed)
    setBusy(false)
    const remaining = applySlugs.filter((s) => !saved.has(s))
    setParam('datasets', remaining.length ? remaining.join(',') : null)
  }

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      {applying && only && (
        <Alert
          type="info"
          showIcon
          title={`Set ${only.label} to column ${applyColumn} for ${plural(ticked.length, 'dataset')}.`}
          description="Untick any dataset to leave it as it is."
          action={
            <Space orientation="vertical" size={4} align="end">
              <Button type="primary" size="small" loading={busy} disabled={ticked.length === 0} onClick={() => void apply()}>
                Apply to all shown
              </Button>
              <Link to={mappingHref({ field: only.key })}>Done</Link>
            </Space>
          }
        />
      )}
      {failures.length > 0 && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setFailures([])}
          title="Some datasets were not changed"
          description={failures.map((f) => <div key={f}>{f}</div>)}
        />
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        {only ? (
          <Space>
            <Text>Showing only {only.label}.</Text>
            <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setParam('field', null)}>
              Show all
            </Button>
          </Space>
        ) : (
          <Text type="secondary">
            Which column or constant feeds each field. Click a cell to change it; changes save immediately.
          </Text>
        )}
        <Space wrap>
          {!only && (
            <Segmented
              size="small"
              value={showAll ? 'all' : 'filters'}
              onChange={(v) => setParam('show', v === 'all' ? 'all' : null)}
              options={[
                { value: 'filters', label: 'Filters' },
                { value: 'all', label: 'All fields' },
              ]}
            />
          )}
          <Checkbox checked={onlyAttention} onChange={(e) => setOnlyAttention(e.target.checked)} aria-label="Only needs attention">
            Only needs attention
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
        scroll={{ x: 280 + ordered.length * 150 + (applying ? 64 : 0) }}
        expandable={{ expandedRowKeys, expandRowByClick: true, onExpand: (_, r) => toggle(r.key) }}
        onRow={(r) => (r.kind === 'group' ? { style: { background: '#fafafa', cursor: 'pointer' } } : {})}
      />
    </Space>
  )
}
