import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Card, Progress, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { parseServerTime } from './adminFormat'
import { getCoverage, searchAnyTerms, termSearch } from './ontologyApi'
import type { AnyTermHit, CoverageRow, TermSearchDataset, TermSearchResult } from './ontologyApi'
import { LEVEL_OPTIONS, levelTag } from './ontologyLevel'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

const DEBOUNCE_MS = 300
const MIN_QUERY = 2
const MAX_TERMS = 5
const SHOWN_VALUES = 3
const PAGE_SIZE = 50
const CORE: Array<[string, string]> = [
  ['cell_type', 'Cell type'], ['tissue', 'Tissue'], ['disease', 'Disease'], ['assay', 'Assay'], ['organism', 'Organism'],
]

type Field = CoverageRow['fields'][number]

/** One table row: a dataset's coverage, and its term-search hit when terms are chosen. */
interface Row {
  slug: string
  name: string
  collection: string | null
  primary_status: string
  derived_from: string[]
  level: string
  coverage?: CoverageRow
  hit?: TermSearchDataset
}

function countLine(n: number, terms: number): string {
  if (terms === 0) return `${n.toLocaleString()} ${n === 1 ? 'dataset' : 'datasets'}`
  const what = terms === 1 ? 'this term' : terms === 2 ? 'both terms' : `all ${terms} terms`
  return `${n.toLocaleString()} ${n === 1 ? 'dataset has' : 'datasets have'} ${what}`
}

function lastChange(iso: string | null): string {
  if (!iso) return '—'
  const t = parseServerTime(iso)
  if (Number.isNaN(t)) return '—'
  const days = Math.floor((Date.now() - t) / 86_400_000)
  if (days < 1) return 'today'
  return days === 1 ? '1 day ago' : `${days} days ago`
}

/** The bound field with the most values still to confirm or map; null when none has any. */
function busiestField(r: CoverageRow): string | null {
  let best: Field | null = null
  for (const f of r.fields) {
    if (!f.bound || f.suggested + f.unmapped <= 0) continue
    if (!best || f.suggested + f.unmapped > best.suggested + best.unmapped) best = f
  }
  return best?.field ?? null
}

function FieldCell({ f }: { f: Field | undefined }) {
  if (!f || !f.bound) return <Text type="secondary">—</Text>
  if (f.total == null) return <Text type="secondary">not recorded</Text>
  const notes = [f.suggested > 0 && `${f.suggested} sugg.`, f.unmapped > 0 && `${f.unmapped} unmapped`].filter(Boolean)
  return (
    <div style={{ minWidth: 90 }}>
      <span>{`${f.mapped}/${f.total}`}</span>
      <Progress percent={f.total > 0 ? Math.round((f.mapped / f.total) * 100) : 0} showInfo={false} size={['100%', 4]} />
      {notes.length > 0 && <Text type="secondary" style={{ fontSize: 12 }}>{notes.join(' · ')}</Text>}
    </div>
  )
}

/** Raw values under a count: the first few, the rest behind a tooltip. */
function RawValues({ values }: { values: string[] }) {
  if (!values.length) return null
  const shown = values.slice(0, SHOWN_VALUES).join(', ')
  const more = values.length - SHOWN_VALUES
  return (
    <Tooltip title={values.join(', ')}>
      <div style={{ fontSize: 12 }}>
        <Text type="secondary">{shown}</Text>
        {more > 0 && <Text type="secondary"> <span>{`+${more} more`}</span></Text>}
      </div>
    </Tooltip>
  )
}

/** The picker for up to 5 terms: a search over every ontology term. */
function TermSearchPicker({ ids, labels, onAdd, onRemove }: {
  ids: string[]
  labels: Record<string, string>
  onAdd: (id: string, label: string | null) => void
  onRemove: (id: string) => void
}) {
  const [text, setText] = useState('')
  const [hits, setHits] = useState<AnyTermHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const search = (t: string) => {
    setText(t)
    clearTimeout(timer.current)
    const id = ++latest.current
    const q = t.trim()
    setSearchError(null)
    if (q.length < MIN_QUERY) {
      setHits([])
      setSearching(false)
      return
    }
    setSearching(true)
    timer.current = setTimeout(() => {
      searchAnyTerms(q).then(
        (found) => {
          if (latest.current !== id) return
          setHits(found)
          setSearching(false)
        },
        (e: unknown) => {
          if (latest.current !== id) return
          setHits([])
          setSearchError(e instanceof Error ? e.message : String(e))
          setSearching(false)
        },
      )
    }, DEBOUNCE_MS)
  }

  const atCap = ids.length >= MAX_TERMS
  const options = hits
    .filter((h) => !ids.includes(h.term_id))
    .map((h) => ({ value: h.term_id, label: `${h.term_id} — ${h.label}`, hit: h }))
  const notFound = searchError ?? (searching ? 'Searching…' : text.trim().length < MIN_QUERY ? 'Type 2 or more letters' : 'No matching terms')

  return (
    <div>
      <Select<string[], { hit?: AnyTermHit }>
        mode="multiple"
        style={{ width: '100%' }}
        aria-label="Terms"
        placeholder="Add a term (cell type, tissue, disease, assay, organism…)"
        value={ids}
        open={atCap ? false : undefined}
        loading={searching}
        searchValue={text}
        onSearch={search}
        filterOption={false}
        options={options}
        tagRender={({ value, onClose }) => (
          <Tag closable onClose={onClose} style={{ marginInlineEnd: 4 }}>
            {labels[String(value)] ?? String(value)} <Text type="secondary" style={{ fontSize: 12 }}>{String(value)}</Text>
          </Tag>
        )}
        notFoundContent={<Text type={searchError ? 'danger' : 'secondary'}>{notFound}</Text>}
        onSelect={(id, opt) => {
          search('')
          onAdd(id, opt.hit?.label ?? null)
        }}
        onDeselect={onRemove}
      />
      {atCap && <Text type="secondary" style={{ fontSize: 12 }}>Up to {MAX_TERMS} terms. Remove one to add another.</Text>}
    </div>
  )
}

/**
 * Every dataset with its ontology mapping coverage, most left to confirm first. Pick up
 * to 5 terms to narrow it to datasets with a mapping to all of them, with the cells
 * behind each. The picked term ids live in `?term=` so a search can be linked.
 */
export default function OntologyDatasets() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { datasets } = useAdminContext()
  const ids = params.getAll('term')
  const idsKey = ids.join('|')

  const [coverage, setCoverage] = useState<CoverageRow[] | null>(null)
  const [coverageError, setCoverageError] = useState<string | null>(null)
  const [includeSuggested, setIncludeSuggested] = useState(false)
  const [hideDerived, setHideDerived] = useState(false)
  const [level, setLevel] = useState<string>('all')
  const [collection, setCollection] = useState<string>('all')
  const [onlySuggested, setOnlySuggested] = useState(false)
  const [result, setResult] = useState<TermSearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Labels of terms picked in this session, ahead of the first response.
  const [picked, setPicked] = useState<Record<string, string>>({})

  useEffect(() => {
    let stale = false
    getCoverage().then(
      (r) => { if (!stale) setCoverage(r) },
      (e: unknown) => { if (!stale) setCoverageError(e instanceof Error ? e.message : String(e)) },
    )
    return () => { stale = true }
  }, [])

  useEffect(() => {
    setResult(null)
    if (!idsKey) {
      setLoading(false)
      setError(null)
      return
    }
    let stale = false
    setLoading(true)
    setError(null)
    termSearch(idsKey.split('|'), includeSuggested).then(
      (r) => {
        if (stale) return
        setResult(r)
        setLoading(false)
      },
      (e: unknown) => {
        if (stale) return
        setError(e instanceof Error ? e.message : String(e))
        setLoading(false)
      },
    )
    return () => {
      stale = true
    }
  }, [idsKey, includeSuggested])

  const labels = useMemo(() => {
    const out: Record<string, string> = { ...picked }
    for (const t of result?.terms ?? []) if (t.label) out[t.term_id] = t.label
    return out
  }, [picked, result])

  const setTerms = (next: string[]) => {
    const p = new URLSearchParams(params)
    p.delete('term')
    for (const t of next) p.append('term', t)
    setParams(p, { replace: true })
  }

  const collections = useMemo(
    () => Array.from(new Set((coverage ?? []).map((r) => r.collection).filter((c): c is string => !!c))).sort(),
    [coverage],
  )

  // No terms: every coverage row, in coverage order. Terms: the search result, in its order.
  const all: Row[] = useMemo(() => {
    const byslug = new Map((coverage ?? []).map((r) => [r.slug, r] as const))
    if (ids.length === 0) return (coverage ?? []).map((c) => ({ ...c, coverage: c }))
    return (result?.datasets ?? []).map((h) => {
      const c = byslug.get(h.slug)
      return { ...h, level: c?.level ?? h.level, coverage: c, hit: h }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverage, result, idsKey])

  const shown = all.filter(
    (r) =>
      !(hideDerived && r.primary_status === 'derived') &&
      (level === 'all' || r.level === level) &&
      (collection === 'all' || r.collection === collection) &&
      (!onlySuggested || !!r.coverage?.fields.some((f) => f.suggested > 0)),
  )

  const fieldLabels = new Map(CORE)
  for (const f of coverage?.[0]?.fields ?? []) if (fieldLabels.has(f.field)) fieldLabels.set(f.field, f.label)
  const names = new Map([
    ...(coverage ?? []).map((r) => [r.slug, r.name] as const),
    ...(result?.datasets ?? []).map((d) => [d.slug, d.name] as const),
    ...datasets.map((d) => [d.slug, d.name] as const),
  ])
  const termCols = result?.terms ?? ids.map((id) => ({ term_id: id, label: labels[id] ?? id }))

  const columns: ColumnsType<Row> = [
    {
      title: 'Dataset',
      key: 'dataset',
      render: (_, r) => (
        <div>
          <Link to={`/admin/datasets/${r.slug}?tab=ontology`} onClick={(e) => e.stopPropagation()}>{r.name}</Link>
          {r.primary_status === 'derived' && (
            <Tag color="purple" style={{ marginLeft: 6 }}>
              {r.derived_from.length > 0 ? `derived from ${r.derived_from.map((s) => names.get(s) ?? s).join(', ')}` : 'derived'}
            </Tag>
          )}
          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.collection ?? '—'}</Text></div>
        </div>
      ),
    },
    {
      title: 'Readiness',
      key: 'level',
      render: (_, r) => {
        const why = r.coverage?.missing[0]?.text
        return why ? <Tooltip title={why}><span>{levelTag(r.level)}</span></Tooltip> : levelTag(r.level)
      },
    },
    ...(ids.length > 0
      ? termCols.map((t) => ({
          title: t.label || labels[t.term_id] || t.term_id,
          key: `term:${t.term_id}`,
          align: 'right' as const,
          render: (_: unknown, r: Row) => {
            const c = r.hit?.per_term[t.term_id]
            if (!c) return '—'
            return (
              <div>
                <span>{c.cells == null ? '—' : c.cells.toLocaleString('en-US')}</span>
                {c.suggested && <div><Text type="secondary" style={{ fontSize: 12 }}>incl. suggestions</Text></div>}
                <RawValues values={c.values} />
              </div>
            )
          },
        }))
      : []),
    ...CORE.map(([key]) => ({
      title: fieldLabels.get(key),
      key,
      render: (_: unknown, r: Row) => (r.coverage ? <FieldCell f={r.coverage.fields.find((f) => f.field === key)} /> : '—'),
    })),
    {
      title: 'To confirm',
      key: 'confirm',
      align: 'right',
      render: (_, r) => (!r.coverage || r.coverage.fields.length === 0 ? '—' : r.coverage.unconfirmed),
    },
    {
      title: 'Flagged',
      key: 'flagged',
      align: 'right',
      render: (_, r) => (!r.coverage || r.coverage.fields.length === 0 ? '—' : r.coverage.fields.reduce((n, f) => n + f.flagged, 0)),
    },
    {
      title: 'Last change',
      key: 'last',
      render: (_, r) => <Text type="secondary">{lastChange(r.coverage?.last_change ?? null)}</Text>,
    },
  ]

  const waiting = (coverage === null && !coverageError) || (ids.length > 0 && (loading || (!result && !error)))

  let emptyText = 'No datasets match'
  if (ids.length > 0) {
    if (hideDerived && (result?.datasets.length ?? 0) > 0) {
      emptyText = 'All matching datasets are derived. Turn off Hide derived to see them.'
    } else if (!includeSuggested) {
      emptyText = `No datasets have a confirmed mapping to ${ids.length === 1 ? 'this term' : 'these terms'}. Turn on Include suggestions to count suggested ones too.`
    }
  }

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <TermSearchPicker
          ids={ids}
          labels={labels}
          onAdd={(id, label) => {
            if (label) setPicked((p) => ({ ...p, [id]: label }))
            setTerms([...ids, id])
          }}
          onRemove={(id) => setTerms(ids.filter((x) => x !== id))}
        />
        <Space size="large" wrap style={{ marginTop: 12 }}>
          <Space>
            <Text type="secondary">Readiness</Text>
            <Select
              aria-label="Readiness"
              value={level}
              onChange={setLevel}
              style={{ width: 160 }}
              options={[{ value: 'all', label: 'All' }, ...LEVEL_OPTIONS]}
            />
          </Space>
          <Space>
            <Text type="secondary">Collection</Text>
            <Select
              aria-label="Collection"
              value={collection}
              onChange={setCollection}
              style={{ width: 220 }}
              options={[{ value: 'all', label: 'All' }, ...collections.map((c) => ({ value: c, label: c }))]}
            />
          </Space>
          <Space>
            <Switch aria-label="Has suggestions to confirm" checked={onlySuggested} onChange={setOnlySuggested} />
            Has suggestions to confirm
          </Space>
        </Space>
        <Space size="large" wrap style={{ marginTop: 12, display: 'flex' }}>
          <Space>
            <Switch aria-label="Include suggestions" checked={includeSuggested} onChange={setIncludeSuggested} />
            Include suggestions
          </Space>
          <Space>
            <Switch aria-label="Hide derived" checked={hideDerived} onChange={setHideDerived} />
            Hide derived
          </Space>
        </Space>
      </Card>

      <Alert
        type="info"
        showIcon
        title="Terms match themselves or anything under them. Only confirmed mappings count unless Include suggestions is on. Cells are counted per dataset, not added up."
        style={{ marginBottom: 16 }}
      />
      {coverageError && <Alert type="error" showIcon title={coverageError} style={{ marginBottom: 16 }} />}
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      {!waiting && !coverageError && !error && (
        <div style={{ marginBottom: 8 }}><Text type="secondary">{countLine(shown.length, ids.length === 0 ? 0 : termCols.length)}</Text></div>
      )}
      <Table<Row>
        rowKey="slug"
        size="small"
        loading={waiting}
        columns={columns}
        dataSource={waiting ? [] : shown}
        scroll={{ x: 900 }}
        pagination={{ pageSize: PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: waiting || coverageError || error ? ' ' : emptyText }}
        onRow={(r) => ({
          style: { cursor: 'pointer' },
          onClick: () => {
            const field = r.coverage ? busiestField(r.coverage) : null
            navigate(`/admin/datasets/${r.slug}?tab=ontology${field ? `&field=${field}` : ''}`)
          },
        })}
      />
      <Text type="secondary" style={{ fontSize: 12 }}>
        Mapped/total values per core field; "sugg." is suggestions waiting for a confirm. Hover a count for the raw values behind it. Click a row to open that dataset's Ontology mapping tab at the field with the most left to do.
      </Text>
    </div>
  )
}
