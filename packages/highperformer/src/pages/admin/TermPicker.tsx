import { useEffect, useRef, useState } from 'react'
import { Segmented, Select, Typography } from 'antd'
import { searchTerms } from './valueMapApi'
import type { MapEntry, TermHit } from './types'

const { Text } = Typography

const DEBOUNCE_MS = 250
// The term search route refuses shorter queries.
const MIN_QUERY = 2
const BOOLEANS = ['true', 'false']

/** A map target: its term id and label, or a placeholder in italics. */
export function TargetText({ target, label, placeholders }: { target: string; label: string | null; placeholders: string[] }) {
  if (placeholders.includes(target)) return <Text italic>{target}</Text>
  return (
    <span>
      <Text code>{target}</Text>
      {label && ` ${label}`}
    </span>
  )
}

function HitLabel({ hit }: { hit: TermHit }) {
  return (
    <div>
      <div>{`${hit.term_id} — ${hit.label}`}</div>
      {hit.matched && hit.matched !== hit.label && (
        <Text type="secondary" style={{ fontSize: 12 }}>synonym: {hit.matched}</Text>
      )}
    </div>
  )
}

interface Props {
  field: string
  /** The raw value being mapped; names the control. */
  name: string
  ontologies: string[]
  placeholders: string[]
  entry: MapEntry | null
  disabled?: boolean
  autoFocus?: boolean
  onBlur?: () => void
  onPick: (target: string) => void
}

/**
 * What one raw value maps to: a search over the field's terms with its
 * placeholders listed first, or true/false for is_primary. Picking calls
 * `onPick` at once.
 */
export default function TermPicker({ field, name, ontologies, placeholders, entry, disabled, autoFocus, onBlur, onPick }: Props) {
  const [text, setText] = useState('')
  const [hits, setHits] = useState<TermHit[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Only the newest search may fill the list.
  const latest = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  // true/false has no search box to focus: focus its first choice, so leaving it can be noticed.
  const group = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (autoFocus && field === 'is_primary') group.current?.querySelector('input')?.focus()
  }, [autoFocus, field])

  if (field === 'is_primary') {
    return (
      <span
        ref={group}
        // Focus moving between true and false is not leaving.
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onBlur?.() }}
      >
        <Segmented
          size="small"
          aria-label={`${name} maps to`}
          options={BOOLEANS}
          value={entry?.target ?? ''}
          disabled={disabled}
          onChange={(v) => onPick(String(v))}
        />
      </span>
    )
  }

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
      searchTerms(field, q).then(
        (found) => {
          if (latest.current !== id) return
          setHits(found)
          setSearching(false)
        },
        (e: unknown) => {
          if (latest.current !== id) return
          setHits([])
          setError(e instanceof Error ? e.message : String(e))
          setSearching(false)
        },
      )
    }, DEBOUNCE_MS)
  }

  const q = text.trim().toLowerCase()
  // A search that found nothing offers every placeholder, saying what one means
  const noMatch = !error && !searching && q.length >= MIN_QUERY && hits.length === 0
  const shownPlaceholders = noMatch ? placeholders : placeholders.filter((p) => !q || p.includes(q))
  const placeholderGroup = noMatch
    ? <Text type="secondary" style={{ whiteSpace: 'normal' }}>{"No matching terms. Use a placeholder instead: its cells won't match any term search."}</Text>
    : 'Placeholders'
  const options = [
    ...(shownPlaceholders.length
      ? [{ label: placeholderGroup, options: shownPlaceholders.map((p) => ({ value: p, label: <Text italic>{p}</Text> })) }]
      : []),
    ...(hits.length ? [{ label: 'Terms', options: hits.map((h) => ({ value: h.term_id, label: <HitLabel hit={h} /> })) }] : []),
  ]
  const notFound = error ?? (searching ? 'Searching…' : q.length < MIN_QUERY ? 'Type 2 or more letters' : 'No matching terms')

  return (
    <Select
      aria-label={`${name} maps to`}
      size="small"
      // A mapped value reads as text until opened, like the mockup's plain rows.
      variant={entry ? 'borderless' : 'outlined'}
      style={{ flex: '1 1 150px', minWidth: 150, maxWidth: 320 }}
      popupMatchSelectWidth={420}
      // Organism has a fixed id list, not an ontology file.
      placeholder={`Search ${ontologies.join(' / ') || (field === 'organism' ? 'organisms' : 'terms')}…`}
      value={entry?.target ?? null}
      labelRender={() => (entry ? <TargetText target={entry.target} label={entry.label} placeholders={placeholders} /> : null)}
      showSearch={{ searchValue: text, onSearch: search, filterOption: false }}
      options={options}
      notFoundContent={<Text type={error ? 'danger' : 'secondary'}>{notFound}</Text>}
      disabled={disabled}
      autoFocus={autoFocus}
      onBlur={onBlur}
      // onSelect, not onChange: picking the current (suggested) target again confirms it.
      onSelect={(target: string) => {
        search('')
        onPick(target)
      }}
    />
  )
}
