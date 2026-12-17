import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Descriptions, Drawer, Table, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { getReference, getTermLabel } from './ontologyApi'
import type { ReferenceField, ReferenceSource } from './ontologyApi'
import OntologyLookup from './OntologyLookup'
import { rowExamples } from './ontologyExamples'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

const CORE_LABELS: Record<string, string> = {
  cell_type: 'Cell type', tissue: 'Tissue', disease: 'Disease', assay: 'Assay', organism: 'Organism', sex: 'Sex',
}
const NORMAL = 'PATO:0000461'

const isUrl = (s: string) => /^(https?:\/\/|www\.)/i.test(s)

/** The origin of a download URL, or null when it cannot be parsed. */
function originOf(url: string | null): string | null {
  if (!url) return null
  try { return new URL(isUrl(url) && !/^https?:/i.test(url) ? `https://${url}` : url).origin } catch { return null }
}

/** A URL shown as its host and path, without the scheme or a trailing slash. */
function urlText(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

function Licence({ s }: { s: ReferenceSource }) {
  if (!s.licence) return <Text type="secondary">Not stated</Text>
  const text = isUrl(s.licence) ? urlText(s.licence) : s.licence
  const href = s.licence_url ?? (isUrl(s.licence) ? (/^https?:/i.test(s.licence) ? s.licence : `https://${s.licence}`) : null)
  return href ? <a href={href} target="_blank" rel="noreferrer">{text}</a> : <span>{text}</span>
}

function termsText(s: ReferenceSource): string {
  if (s.term_count == null) return '—'
  const n = s.term_count.toLocaleString('en-US')
  if (s.kind === 'builtin') return `${n} terms, built in`
  return `${n} ${s.kind === 'genes' ? 'genes' : 'terms'}`
}

function Detail({ s, fields, label }: { s: ReferenceSource; fields: ReferenceField[]; label: (k: string) => string }) {
  const refs = fields.filter((f) => s.fields.includes(f.field))
  const roots = Array.from(new Set(refs.map((f) => f.root).filter((r): r is string => !!r)))
  const [rootLabels, setRootLabels] = useState<Record<string, string | null>>({})
  const rootKey = roots.join(',')

  useEffect(() => {
    let stale = false
    for (const r of rootKey ? rootKey.split(',') : []) {
      getTermLabel(r).then(
        (l) => { if (!stale) setRootLabels((m) => ({ ...m, [r]: l })) },
        () => {},
      )
    }
    return () => { stale = true }
  }, [rootKey])

  const older = s.releases.filter((r) => !r.active)
  return (
    <>
      <Descriptions column={1} size="small" bordered>
        <Descriptions.Item label="Full name">{s.full_name}</Descriptions.Item>
        <Descriptions.Item label="Publisher">{s.publisher}</Descriptions.Item>
        <Descriptions.Item label="Licence"><Licence s={s} /></Descriptions.Item>
        <Descriptions.Item label="Download URL">{s.download_url ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Download sha256">
          {s.download_sha256 ? <Text code copyable>{s.download_sha256}</Text> : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="Built">{s.built ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Version">{s.version ?? '—'}</Descriptions.Item>
      </Descriptions>

      {refs.length > 0 && (
        <>
          <Typography.Title level={5} style={{ marginTop: 20 }}>Fields</Typography.Title>
          {refs.map((f) => {
            const root = f.root ? (rootLabels[f.root] ? `${rootLabels[f.root]} (${f.root})` : f.root) : null
            return (
              <div key={f.field} style={{ marginBottom: 12 }}>
                <Text strong>{label(f.field)}</Text>
                <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                  {root && <li>Limited to terms under {root}</li>}
                  {f.only.length > 0 && <li>Only: {f.only.join(', ')}</li>}
                  {f.extra.length > 0 && <li>Also allowed: {f.extra.join(', ')}</li>}
                  {f.placeholders.length > 0 && <li>Placeholders: {f.placeholders.join(', ')}</li>}
                  {!root && f.only.length === 0 && f.extra.length === 0 && f.placeholders.length === 0 && <li>No limits</li>}
                </ul>
              </div>
            )
          })}
        </>
      )}

      {s.kind === 'ontology' && (
        <>
          <Typography.Title level={5} style={{ marginTop: 20 }}>Look up a term</Typography.Title>
          <OntologyLookup key={s.name} ontology={s.name} publisher={s.publisher} label={label} />
        </>
      )}

      <Typography.Title level={5} style={{ marginTop: 20 }}>Older releases still in use</Typography.Title>
      {older.length === 0 ? (
        <Text type="secondary">None. Every mapping uses the current release.</Text>
      ) : (
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          {older.map((r) => (
            <li key={r.version}>{r.version}: used by {r.confirmed} confirmed, {r.suggested} suggested mappings</li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Every ontology and gene list the app uses: where it came from, its version and licence. */
export default function OntologySources() {
  const { fields: adminFields } = useAdminContext()
  const [data, setData] = useState<{ sources: ReferenceSource[]; fields: ReferenceField[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<ReferenceSource | null>(null)
  // ?source=CL opens that source's details: the Ontology mapping tab links here.
  const [params, setParams] = useSearchParams()
  const wanted = params.get('source')
  useEffect(() => {
    if (wanted && data) setOpen(data.sources.find((s) => s.name === wanted) ?? null)
  }, [wanted, data])
  const close = () => {
    setOpen(null)
    if (wanted) setParams((prev) => { const next = new URLSearchParams(prev); next.delete('source'); return next }, { replace: true })
  }

  useEffect(() => {
    let stale = false
    getReference().then(
      (r) => { if (!stale) setData(r) },
      (e: unknown) => { if (!stale) setError(e instanceof Error ? e.message : String(e)) },
    )
    return () => { stale = true }
  }, [])

  const labels = new Map(Object.entries(CORE_LABELS))
  for (const f of adminFields) labels.set(f.key, f.label)
  const label = (k: string) => labels.get(k) ?? k

  const usedFor = (s: ReferenceSource): string => {
    if (s.kind === 'genes') return 'Gene IDs'
    const plain: string[] = []
    const limited: string[] = []
    for (const k of s.fields) {
      const ref = data?.fields.find((f) => f.field === k)
      // A root in another ontology means this source adds only the extra terms.
      const qualified = !!ref?.root && ref.root.split(':')[0] !== s.name
      if (!qualified || !ref) plain.push(label(k))
      else limited.push(`${label(k)} (${ref.extra.length === 1 && ref.extra[0] === NORMAL ? 'normal only' : 'some terms only'})`)
    }
    return [...plain, ...limited].join(', ')
  }

  const columns: ColumnsType<ReferenceSource> = [
    {
      title: 'Source',
      key: 'source',
      render: (_, s) => (
        <div>
          <Text strong>{s.name}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>{s.full_name}</Text></div>
        </div>
      ),
    },
    {
      title: 'Used for',
      key: 'used',
      render: (_, s) => {
        const examples = rowExamples(s.name, s.organism)
        return (
          <div>
            {usedFor(s) || '—'}
            {examples.length > 0 && (
              <div><Text type="secondary" style={{ fontSize: 12 }}>{`e.g. ${examples.join(', ')}`}</Text></div>
            )}
          </div>
        )
      },
    },
    { title: 'Version', key: 'version', render: (_, s) => s.version ?? '—' },
    { title: 'Terms', key: 'terms', render: (_, s) => termsText(s) },
    {
      title: 'Mappings',
      key: 'mappings',
      render: (_, s) => (
        <div>
          <span>{s.mappings.confirmed}</span>
          {s.mappings.suggested > 0 && (
            <div><Text type="secondary" style={{ fontSize: 12 }}>{`${s.mappings.suggested} suggested`}</Text></div>
          )}
        </div>
      ),
    },
    {
      title: 'Publisher',
      key: 'publisher',
      render: (_, s) => {
        const origin = originOf(s.download_url)
        return origin ? (
          <a href={origin} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{s.publisher}</a>
        ) : (
          <Text type="secondary">{s.publisher}</Text>
        )
      },
    },
  ]

  return (
    <div>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
      <Table<ReferenceSource>
        rowKey={(s) => `${s.kind}/${s.name}/${s.organism ?? ''}`}
        size="small"
        loading={data === null && !error}
        columns={columns}
        dataSource={data?.sources ?? []}
        pagination={false}
        scroll={{ x: 800 }}
        onRow={(s) => ({ style: { cursor: 'pointer' }, onClick: () => setOpen(s) })}
      />
      <Text type="secondary" style={{ fontSize: 12 }}>
        Mappings counts confirmed value mappings that use the source, with suggested ones beneath. Click a row for provenance and limits.
      </Text>
      <Drawer
        open={open !== null}
        onClose={close}
        size="large"
        title={open ? `${open.name}: ${open.full_name}` : ''}
        destroyOnHidden
      >
        {open && data && <Detail s={open} fields={data.fields} label={label} />}
      </Drawer>
    </div>
  )
}
