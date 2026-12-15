import { useEffect, useMemo, useState } from 'react'
import { Alert, Progress, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link, useNavigate } from 'react-router-dom'
import { parseServerTime } from './adminFormat'
import { getCoverage } from './ontologyApi'
import type { CoverageRow } from './ontologyApi'
import { LEVEL_OPTIONS, levelTag } from './ontologyLevel'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

const PAGE_SIZE = 50
const CORE: Array<[string, string]> = [
  ['cell_type', 'Cell type'], ['tissue', 'Tissue'], ['disease', 'Disease'], ['assay', 'Assay'], ['organism', 'Organism'],
]

type Field = CoverageRow['fields'][number]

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
  if (!f || !f.bound) return <Text type="secondary">not bound</Text>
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

/** Mapping coverage of every dataset, the ones with most left to confirm first. */
export default function OntologyCoverage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<CoverageRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [level, setLevel] = useState<string>('all')
  const [collection, setCollection] = useState<string>('all')
  const [onlySuggested, setOnlySuggested] = useState(false)

  useEffect(() => {
    let stale = false
    getCoverage().then(
      (r) => { if (!stale) setRows(r) },
      (e: unknown) => { if (!stale) setError(e instanceof Error ? e.message : String(e)) },
    )
    return () => { stale = true }
  }, [])

  const collections = useMemo(
    () => Array.from(new Set((rows ?? []).map((r) => r.collection).filter((c): c is string => !!c))).sort(),
    [rows],
  )
  const shown = (rows ?? []).filter(
    (r) =>
      (level === 'all' || r.level === level) &&
      (collection === 'all' || r.collection === collection) &&
      (!onlySuggested || r.fields.some((f) => f.suggested > 0)),
  )
  const labels = new Map(CORE)
  for (const f of rows?.[0]?.fields ?? []) if (labels.has(f.field)) labels.set(f.field, f.label)
  const { datasets } = useAdminContext()
  const names = new Map([...(rows ?? []).map((r) => [r.slug, r.name] as const), ...datasets.map((d) => [d.slug, d.name] as const)])

  const columns: ColumnsType<CoverageRow> = [
    {
      title: 'Dataset',
      key: 'dataset',
      render: (_, r) => (
        <div>
          <Link to={`/admin/datasets/${r.slug}?tab=ontology`} onClick={(e) => e.stopPropagation()}>{r.name}</Link>
          {r.primary_status === 'derived' && (
            <Tooltip title={r.derived_from.length > 0 ? `Derived from ${r.derived_from.map((s) => names.get(s) ?? s).join(', ')}` : undefined}>
              <Tag color="purple" style={{ marginLeft: 6 }}>derived</Tag>
            </Tooltip>
          )}
          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.collection ?? '—'}</Text></div>
        </div>
      ),
    },
    {
      title: 'Level',
      key: 'level',
      render: (_, r) => {
        const why = r.missing[0]?.text
        return why ? <Tooltip title={why}><span>{levelTag(r.level)}</span></Tooltip> : levelTag(r.level)
      },
    },
    ...CORE.map(([key]) => ({
      title: labels.get(key),
      key,
      render: (_: unknown, r: CoverageRow) => <FieldCell f={r.fields.find((f) => f.field === key)} />,
    })),
    {
      title: 'To confirm',
      key: 'confirm',
      align: 'right',
      render: (_, r) => (r.fields.length === 0 ? '—' : r.unconfirmed),
    },
    {
      title: 'Flagged',
      key: 'flagged',
      align: 'right',
      render: (_, r) => (r.fields.length === 0 ? '—' : r.fields.reduce((n, f) => n + f.flagged, 0)),
    },
    {
      title: 'Last change',
      key: 'last',
      render: (_, r) => <Text type="secondary">{lastChange(r.last_change)}</Text>,
    },
  ]

  return (
    <div>
      <Alert
        type="info"
        showIcon
        title="Only confirmed mappings are searchable. Datasets with the most values left to confirm are at the top."
        style={{ marginBottom: 16 }}
      />
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Space size="large" wrap style={{ marginBottom: 12 }}>
        <Space>
          <Text type="secondary">Level</Text>
          <Select
            aria-label="Level"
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
      <Table<CoverageRow>
        rowKey="slug"
        size="small"
        loading={rows === null && !error}
        columns={columns}
        dataSource={shown}
        scroll={{ x: 900 }}
        pagination={{ pageSize: PAGE_SIZE, hideOnSinglePage: true, showSizeChanger: false }}
        onRow={(r) => ({
          style: { cursor: 'pointer' },
          onClick: () => {
            const field = busiestField(r)
            navigate(`/admin/datasets/${r.slug}?tab=ontology${field ? `&field=${field}` : ''}`)
          },
        })}
      />
      <Text type="secondary" style={{ fontSize: 12 }}>
        Mapped/total values per core field; "sugg." is suggestions waiting for a confirm. Click a row to open that dataset's Ontology tab at the field with the most left to do.
      </Text>
    </div>
  )
}
