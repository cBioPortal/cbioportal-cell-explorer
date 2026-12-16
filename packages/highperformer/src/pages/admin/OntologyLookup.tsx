import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Input, Spin, Tag, Typography } from 'antd'
import { getTermDetail, searchOntology } from './ontologyApi'
import type { OntologyHit, TermDetail } from './ontologyApi'
import { LOOKUP_EXAMPLES } from './ontologyExamples'

const { Text } = Typography

const DEBOUNCE_MS = 300
const MIN_QUERY = 2

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function FieldTags({ fields, label }: { fields: string[]; label: (k: string) => string }) {
  return (
    <>
      {fields.map((f) => <Tag key={f} color="blue">{`accepted for ${label(f)}`}</Tag>)}
    </>
  )
}

/** Search one ontology and read a term's details, without leaving the drawer. */
export default function OntologyLookup({ ontology, publisher, label }: { ontology: string; publisher: string; label: (k: string) => string }) {
  const [text, setText] = useState('')
  const [hits, setHits] = useState<OntologyHit[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [term, setTerm] = useState<TermDetail | null>(null)
  const [missing, setMissing] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(0)
  const opened = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const search = (t: string) => {
    setText(t)
    clearTimeout(timer.current)
    const id = ++latest.current
    const q = t.trim()
    setError(null)
    if (q.length < MIN_QUERY) {
      setHits([])
      setSearching(false)
      return
    }
    setSearching(true)
    timer.current = setTimeout(() => {
      searchOntology(ontology, q).then(
        (found) => {
          if (latest.current !== id) return
          setHits(found)
          setSearching(false)
        },
        (e: unknown) => {
          if (latest.current !== id) return
          setHits([])
          setError(message(e))
          setSearching(false)
        },
      )
    }, DEBOUNCE_MS)
  }

  const open = (termId: string) => {
    const id = ++opened.current
    setOpening(true)
    setError(null)
    setMissing(null)
    getTermDetail(termId).then(
      (d) => {
        if (opened.current !== id) return
        setOpening(false)
        if (d) setTerm(d)
        else { setTerm(null); setMissing(termId) }
      },
      (e: unknown) => {
        if (opened.current !== id) return
        setOpening(false)
        setError(message(e))
      },
    )
  }

  const back = () => {
    opened.current++
    setTerm(null)
    setMissing(null)
    setOpening(false)
    setError(null)
  }

  const inDetail = term !== null || missing !== null

  return (
    <div>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      {inDetail ? (
        <div>
          <Button type="link" size="small" onClick={back} style={{ paddingLeft: 0 }}>Back to results</Button>
          {missing !== null ? (
            <div><Text strong>Term not found</Text> <Text type="secondary">{missing}</Text></div>
          ) : term && (
            <div>
              <Typography.Title level={5} style={{ marginBottom: 0 }}>{term.label}</Typography.Title>
              <Text type="secondary">{term.term_id}</Text>
              {term.deprecated && (
                <div style={{ marginTop: 8 }}>
                  <Tag color="orange">deprecated</Tag>
                  {term.replaced_by && (
                    <span>
                      {'→ use '}
                      <Button type="link" size="small" style={{ padding: 0 }} onClick={() => open(term.replaced_by!)}>{term.replaced_by}</Button>
                    </span>
                  )}
                </div>
              )}
              {term.description && <p style={{ marginTop: 8 }}>{term.description}</p>}
              {term.synonyms.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <Text strong>Synonyms</Text>
                  <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                    {term.synonyms.map((s) => <li key={s}>{s}</li>)}
                  </ul>
                </div>
              )}
              {term.parents.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <Text strong>Parents</Text>
                  <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                    {term.parents.map((p) => (
                      <li key={p.term_id}>
                        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => open(p.term_id)}>{p.label || p.term_id}</Button>
                        {' '}<Text type="secondary" style={{ fontSize: 12 }}>{p.term_id}</Text>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {term.fields.length > 0 && <div style={{ marginTop: 8 }}><FieldTags fields={term.fields} label={label} /></div>}
              {term.term_url && (
                <div style={{ marginTop: 8 }}>
                  <a href={term.term_url} target="_blank" rel="noreferrer">{`Open on ${publisher}`}</a>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <Input
            allowClear
            aria-label={`Look up a term in ${ontology}`}
            placeholder="Look up a term by name or id"
            value={text}
            onChange={(e) => search(e.target.value)}
          />
          <div style={{ marginTop: 8 }}>
            {searching ? (
              <Text type="secondary">Searching…</Text>
            ) : text.trim().length === 0 && LOOKUP_EXAMPLES[ontology] ? (
              <div>
                <Text type="secondary">Try:</Text>
                {LOOKUP_EXAMPLES[ontology].map((q) => (
                  <Button key={q} type="link" size="small" onClick={() => search(q)}>{q}</Button>
                ))}
              </div>
            ) : text.trim().length < MIN_QUERY ? (
              <Text type="secondary">Type 2 or more letters</Text>
            ) : hits.length === 0 && !error ? (
              <Text type="secondary">No matching terms</Text>
            ) : (
              <Spin spinning={opening}>
                {hits.map((h) => (
                  <div
                    key={h.term_id}
                    role="button"
                    tabIndex={0}
                    style={{ cursor: 'pointer', padding: '8px 0', borderBottom: '1px solid rgba(128,128,128,0.2)' }}
                    onClick={() => open(h.term_id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') open(h.term_id) }}
                  >
                    <Text strong>{h.label}</Text> <Text type="secondary" style={{ fontSize: 12 }}>{h.term_id}</Text>
                    {h.deprecated && <Tag color="orange" style={{ marginLeft: 6 }}>deprecated</Tag>}
                    <div><FieldTags fields={h.fields ?? []} label={label} /></div>
                  </div>
                ))}
              </Spin>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
