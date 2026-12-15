import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Card, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link, useSearchParams } from 'react-router-dom'
import { searchAnyTerms, termSearch } from './ontologyApi'
import type { AnyTermHit, TermSearchDataset, TermSearchResult } from './ontologyApi'

const { Text } = Typography

const DEBOUNCE_MS = 300
const MIN_QUERY = 2
const MAX_TERMS = 5
const SHOWN_VALUES = 3
const PAGE_SIZE = 50

const LEVELS: Record<string, { label: string; color: string }> = {
  harmonised: { label: 'Harmonised', color: 'green' },
  described: { label: 'Described', color: 'gold' },
  explorable: { label: 'Explorable', color: 'gold' },
  not_explorable: { label: 'Not explorable', color: 'red' },
}

function levelTag(level: string) {
  const known = LEVELS[level] ?? LEVELS[level.toLowerCase().replace(/[\s-]+/g, '_')]
  return <Tag color={known?.color}>{known?.label ?? level}</Tag>
}

function headerLine(n: number, terms: number): string {
  const what = terms === 1 ? 'this term' : terms === 2 ? 'both terms' : `all ${terms} terms`
  return `${n.toLocaleString()} ${n === 1 ? 'dataset has' : 'datasets have'} ${what}`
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

/**
 * Find datasets with a confirmed mapping to all of the picked terms (up to 5), with the
 * cells behind each. The picked term ids live in `?term=` so a search can be linked.
 */
export default function OntologySearch() {
  const [params, setParams] = useSearchParams()
  const ids = params.getAll('term')
  const idsKey = ids.join('|')
  const [includeSuggested, setIncludeSuggested] = useState(false)
  const [hideDerived, setHideDerived] = useState(false)
  const [result, setResult] = useState<TermSearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Labels of terms picked in this session, ahead of the first response.
  const [picked, setPicked] = useState<Record<string, string>>({})

  const [text, setText] = useState('')
  const [hits, setHits] = useState<AnyTermHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!idsKey) {
      setResult(null)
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
        setResult(null)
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
  const notFound = searchError ?? (text.trim().length < MIN_QUERY ? 'Type 2 or more letters' : 'No matching terms')

  const termCols = result?.terms ?? ids.map((id) => ({ term_id: id, label: labels[id] ?? id }))
  const rows = (result?.datasets ?? []).filter((d) => !(hideDerived && d.primary_status === 'derived'))
  const names = new Map((result?.datasets ?? []).map((d) => [d.slug, d.name]))

  const columns: ColumnsType<TermSearchDataset> = [
    {
      title: 'Dataset',
      key: 'dataset',
      render: (_, d) => (
        <div>
          <Link to={`/admin/datasets/${d.slug}?tab=ontology`}>{d.name}</Link>
          {d.derived_from.length > 0 && (
            <Tag color="purple" style={{ marginLeft: 6 }}>
              derived from {d.derived_from.map((s) => names.get(s) ?? s).join(', ')}
            </Tag>
          )}
          {d.collection && <div><Text type="secondary" style={{ fontSize: 12 }}>{d.collection}</Text></div>}
        </div>
      ),
    },
    { title: 'Level', key: 'level', render: (_, d) => levelTag(d.level) },
    ...termCols.map((t) => ({
      title: t.label || labels[t.term_id] || t.term_id,
      key: t.term_id,
      align: 'right' as const,
      render: (_: unknown, d: TermSearchDataset) => {
        const c = d.per_term[t.term_id]
        if (!c) return '—'
        return (
          <div>
            <span>{c.cells == null ? '—' : c.cells.toLocaleString('en-US')}</span>
            {c.suggested && <div><Text type="secondary" style={{ fontSize: 12 }}>incl. suggestions</Text></div>}
            <RawValues values={c.values} />
          </div>
        )
      },
    })),
  ]

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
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
            if (opt.hit) setPicked((p) => ({ ...p, [id]: opt.hit!.label }))
            search('')
            setTerms([...ids, id])
          }}
          onDeselect={(id) => setTerms(ids.filter((x) => x !== id))}
        />
        {atCap && <Text type="secondary" style={{ fontSize: 12 }}>Up to {MAX_TERMS} terms. Remove one to add another.</Text>}
        <Space size="large" wrap style={{ marginTop: 12 }}>
          <Space>
            <Switch aria-label="Include suggestions" checked={includeSuggested} onChange={setIncludeSuggested} />
            Include suggestions
          </Space>
          <Space>
            <Switch aria-label="Hide derived" checked={hideDerived} onChange={setHideDerived} />
            Hide derived
          </Space>
          <Text type="secondary">Matches the term or anything under it · only confirmed mappings · cells counted per dataset, not added up</Text>
        </Space>
      </Card>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      {ids.length === 0 ? (
        <Card><Text type="secondary">Pick a term to see which datasets have it.</Text></Card>
      ) : (
        <Card>
          {result && <div style={{ marginBottom: 8 }}><Text type="secondary">{headerLine(rows.length, termCols.length)}</Text></div>}
          <Table<TermSearchDataset>
            rowKey="slug"
            size="small"
            loading={loading}
            columns={columns}
            dataSource={rows}
            pagination={{ pageSize: PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
            locale={{
              emptyText: !result || loading || error ? ' ' : result.datasets.length > 0 ? (
                  'All matching datasets are derived. Turn off Hide derived to see them.'
                ) : (
                <div>
                  No dataset has a confirmed mapping to these terms.
                  <br />
                  <Link to="/admin/ontology?tab=coverage">See which datasets still need mapping on Coverage →</Link>
                </div>
              ),
            }}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>Click a dataset to open its Ontology tab. Hover a count for the raw values behind it.</Text>
        </Card>
      )}
    </div>
  )
}
