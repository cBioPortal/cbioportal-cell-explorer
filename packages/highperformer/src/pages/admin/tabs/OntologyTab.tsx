import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import VersionTag from '../VersionTag'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Card, Space, Typography, message, Tooltip } from 'antd'
import MapHistoryCard from '../MapHistoryCard'
import StoreRefreshButton from '../StoreRefreshButton'
import { useAdminContext } from '../useAdminData'
import ValueMapTable from '../ValueMapTable'
import { getValueMap, runSuggestions } from '../valueMapApi'
import { getReference } from '../ontologyApi'
import type { AdminDataset, FieldMap, ValueMap } from '../types'

const { Text, Title } = Typography

/** Fields that can be mapped now: before values are recorded a column field lists none, so only constants. */
const mappable = (map: ValueMap): FieldMap[] => map.fields.filter((m) => map.recorded || m.constant != null)

/** The field to show: `wanted` if mappable, else the first with work left, else the first; null when none. */
export function pickField(map: ValueMap, wanted: string | null): string | null {
  const listed = mappable(map)
  if (wanted && listed.some((m) => m.field === wanted)) return wanted
  const work = listed.find((m) => m.counts.unmapped + m.counts.suggested > 0)
  return (work ?? listed[0])?.field ?? null
}

const needsAttention = (m: FieldMap) => m.counts.unmapped > 0 || m.counts.flagged > 0 || m.orphaned.length > 0

const ITEM: CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
  padding: '7px 12px', borderLeft: '3px solid transparent',
}
const GROUP: CSSProperties = { fontSize: 11, textTransform: 'uppercase', padding: '8px 12px 4px' }

function Dot({ testId }: { testId: string }) {
  return (
    <span
      data-testid={testId}
      title="has unmapped, flagged or orphaned values"
      style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#faad14', marginLeft: 6 }}
    />
  )
}

/** Where the field's values come from, and the ontology release; the value count is on the table. */
/** Each ontology's full name and publisher, for the hover on its release. Empty until loaded, or if it fails. */
function useSourceNames(): Map<string, string> {
  const [names, setNames] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    let stale = false
    getReference()
      .then((r) => { if (!stale) setNames(new Map(r.sources.map((s) => [s.name, `${s.full_name} (${s.publisher})`]))) })
      .catch(() => {})
    return () => { stale = true }
  }, [])
  return names
}

/** One release, e.g. "CL v2026-03-26": links to that ontology on Reference data; the full name shows on hover. */
function Release({ text, names }: { text: string; names: Map<string, string> }) {
  const name = text.split(' ')[0]
  const full = names.get(name)
  return (
    <Tooltip title={full ? `${full}. Opens its details in Reference data.` : 'Opens its details in Reference data.'}>
      <Link to={`/admin/reference-data?source=${encodeURIComponent(name)}`}>{text}</Link>
    </Tooltip>
  )
}

function Source({ map, names }: { map: FieldMap; names: Map<string, string> }) {
  const releases = map.release ? map.release.split(', ') : []
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      {map.constant != null ? 'constant ' : 'reads from '}
      <Text code>{map.constant ?? map.column}</Text>
      {releases.map((r, i) => (
        <span key={r}>
          {i === 0 ? ' · ' : ', '}
          <Release text={r} names={names} />
        </span>
      ))}
    </Text>
  )
}

interface Props {
  /** The dataset as the selected store describes it (its own columns and links). */
  dataset: AdminDataset
  /** A draft store's id: values come from that draft. Absent for the live store. */
  store?: string
  /** The selected store's version, for the notes and messages; with `store`. */
  version?: number
  /** The selected version, tagged on the values that come from it; absent with one version. */
  tagVersion?: number
  /** After the selected store's metadata is refreshed, so the page reloads the stores and the dataset. */
  onChanged?: () => Promise<void>
  /** Open another tab of the dataset page. */
  onOpen: (tab: string) => void
  /** After a value-map change, so the page can refresh the level. */
  onMapChanged?: () => void
}

/** One dataset's ontology mapping: pick a bound field, map its values to terms, see and undo changes. */
export default function OntologyTab({ dataset, store, tagVersion, onChanged, onOpen, onMapChanged }: Props) {
  const { fields } = useAdminContext()
  const [params, setParams] = useSearchParams()
  const sourceNames = useSourceNames()
  const [valueMap, setValueMap] = useState<ValueMap | null>(null)
  const [mapError, setMapError] = useState<string | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  // Bumps after a value save, so the history card reloads.
  const [historyTick, setHistoryTick] = useState(0)

  // Only the newest load may land.
  const latestLoad = useRef(0)
  const loadMap = useCallback(async () => {
    const id = ++latestLoad.current
    try {
      const map = await getValueMap(dataset.slug, store)
      if (latestLoad.current !== id) return
      setValueMap(map)
      setMapError(null)
    } catch (e) {
      if (latestLoad.current === id) setMapError(e instanceof Error ? e.message : String(e))
    }
  }, [dataset.slug, store])
  const mapChanged = useCallback(async () => {
    await loadMap()
    setHistoryTick((n) => n + 1)
    onMapChanged?.()
  }, [loadMap, onMapChanged])
  // A binding change or metadata refresh hands over a new dataset: its map may differ.
  useEffect(() => {
    void loadMap()
  }, [dataset, loadMap])

  const labelOf = useMemo(() => {
    const byKey = new Map(fields.map((f) => [f.key, f.label]))
    return (key: string) => byKey.get(key) ?? key
  }, [fields])

  const suggestAll = async () => {
    setSuggesting(true)
    try {
      await runSuggestions(dataset.slug, null, store)
      await mapChanged()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSuggesting(false)
    }
  }
  const select = (key: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('field', key)
        return next
      },
      { replace: true },
    )

  if (mapError && !valueMap) return <Text type="danger">{`Value map: ${mapError}`}</Text>
  if (!valueMap) return null

  const listed = mappable(valueMap)
  const waiting = valueMap.fields.filter((m) => !listed.includes(m))
  const inMap = new Set(valueMap.fields.map((m) => m.field))
  // A field reading from a column that is missing or can't be used has no values, for a different reason.
  const problems = new Map((dataset.bindings ?? []).filter((b) => b.problem).map((b) => [b.field, b.problem]))
  const schemaOut = fields.filter((f) => f.kind === 'schema' && !inMap.has(f.key))
  const broken = schemaOut.filter((f) => problems.has(f.key))
  const unbound = schemaOut.filter((f) => !problems.has(f.key))
  const selected = pickField(valueMap, params.get('field'))
  const shown = listed.find((m) => m.field === selected) ?? null

  if (valueMap.fields.length === 0) {
    return (
      <Text type="secondary">
        No field has values to map. <a onClick={() => onOpen('fields')}>Choose what each field reads from on the Field mapping tab.</a>
      </Text>
    )
  }

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      {valueMap.recorded === false && (
        <Space size={8}>
          <Text type="secondary">Values not recorded yet — refresh this dataset's metadata.</Text>
          <StoreRefreshButton dataset={dataset} store={store ? { id: store, is_active: false } : undefined} onRefreshed={() => void onChanged?.()} />
        </Space>
      )}
      {mapError && <Text type="danger">{`Value map: ${mapError}`}</Text>}

      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <Card size="small" style={{ width: 220, flex: 'none' }} styles={{ body: { padding: '4px 0' } }}>
          <Text type="secondary" style={GROUP}>Fields with values</Text>
          {listed.map((m) => {
            const on = m.field === selected
            return (
              <div
                key={m.field}
                data-testid={`ontology-field-${m.field}`}
                role="button"
                onClick={() => select(m.field)}
                style={{ ...ITEM, cursor: 'pointer', background: on ? '#e6f4ff' : undefined, borderLeftColor: on ? '#1677ff' : 'transparent' }}
              >
                <Text strong={on} style={{ wordBreak: 'normal', overflowWrap: 'normal' }}>{labelOf(m.field)}</Text>
                <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                  {`${m.counts.mapped}/${m.values.length}`}
                  {m.counts.suggested > 0 && ` · ${m.counts.suggested} sugg.`}
                  {needsAttention(m) && <Dot testId={`attention-${m.field}`} />}
                </Text>
              </div>
            )
          })}
          {(waiting.length > 0 || broken.length > 0 || unbound.length > 0) && <Text type="secondary" style={GROUP}>No values</Text>}
          {waiting.map((m) => (
            <div key={m.field} data-testid={`ontology-field-${m.field}`} style={ITEM}>
              <Text type="secondary">{labelOf(m.field)}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>values not recorded</Text>
            </div>
          ))}
          {broken.map((f) => (
            <div key={f.key} data-testid={`ontology-field-${f.key}`} style={ITEM}>
              <Text type="secondary">{f.label}</Text>
              <Text type="warning" style={{ fontSize: 12 }}>{problems.get(f.key) === 'missing' ? 'column missing' : "column can't be used"}</Text>
            </div>
          ))}
          {unbound.map((f) => (
            <div key={f.key} data-testid={`ontology-field-${f.key}`} style={ITEM}>
              <Text type="secondary">{f.label}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>—</Text>
            </div>
          ))}
          {valueMap.recorded && listed.length > 0 && (
            <div style={{ padding: '8px 10px 6px', borderTop: '1px solid #f0f0f0', marginTop: 4 }}>
              <Tooltip title="Suggests terms for every field with values. Suggestions are not used until they are confirmed.">
                <Button size="small" block loading={suggesting} onClick={() => void suggestAll()}>
                  Suggest all
                </Button>
              </Tooltip>
            </div>
          )}
        </Card>

        <div style={{ flex: 1, minWidth: 0 }}>
          {shown && (
            <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
              <Card size="small">
                <div data-testid="ontology-pane-header" style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10, marginBottom: 10 }}>
                  <Title level={5} style={{ margin: 0 }} data-testid="ontology-pane-title">{labelOf(shown.field)}</Title>
                  <Source map={shown} names={sourceNames} />
                  <VersionTag version={tagVersion} prefix="Values from version" />
                </div>
                {/* Keyed by field so the status filter starts at All for each field. */}
                <ValueMapTable key={shown.field} slug={dataset.slug} store={store} map={shown} onChanged={mapChanged} />
              </Card>
              <MapHistoryCard
                slug={dataset.slug}
                fields={listed.map((m) => ({ key: m.field, label: labelOf(m.field) }))}
                field={shown.field}
                refresh={historyTick}
                onChanged={loadMap}
              />
            </Space>
          )}
        </div>
      </div>
    </Space>
  )
}
