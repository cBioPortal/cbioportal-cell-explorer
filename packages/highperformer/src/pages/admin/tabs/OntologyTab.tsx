import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { versionName } from '../storeStage'
import { useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, Space, Typography, message } from 'antd'
import MapHistoryCard from '../MapHistoryCard'
import StoreRefreshButton from '../StoreRefreshButton'
import { useAdminContext } from '../useAdminData'
import ValueMapTable from '../ValueMapTable'
import { getValueMap, runSuggestions } from '../valueMapApi'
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
function Source({ map }: { map: FieldMap }) {
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      {map.constant != null ? 'constant ' : 'from column '}
      <Text code>{map.constant ?? map.column}</Text>
      {map.release && ` · ${map.release}`}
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
  /** After the selected store's metadata is refreshed, so the page reloads the stores and the dataset. */
  onChanged?: () => Promise<void>
  /** Open another tab of the dataset page. */
  onOpen: (tab: string) => void
  /** After a value-map change, so the page can refresh the level. */
  onMapChanged?: () => void
}

/** One dataset's ontology mapping: pick a bound field, map its values to terms, see and undo changes. */
export default function OntologyTab({ dataset, store, version, onChanged, onOpen, onMapChanged }: Props) {
  const { fields } = useAdminContext()
  const [params, setParams] = useSearchParams()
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
  // A field bound to a column that is missing or can't be used is bound, just not mappable.
  const problems = new Map((dataset.bindings ?? []).filter((b) => b.problem).map((b) => [b.field, b.problem]))
  const schemaOut = fields.filter((f) => f.kind === 'schema' && !inMap.has(f.key))
  const broken = schemaOut.filter((f) => problems.has(f.key))
  const unbound = schemaOut.filter((f) => !problems.has(f.key))
  const selected = pickField(valueMap, params.get('field'))
  const shown = listed.find((m) => m.field === selected) ?? null

  if (valueMap.fields.length === 0) {
    return (
      <Text type="secondary">
        No fields bound. <a onClick={() => onOpen('fields')}>Bind fields on the Fields tab.</a>
      </Text>
    )
  }

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      {store && (
        <Alert
          type="info"
          showIcon
          title={`Values come from ${versionName(version)}. Mappings are shared with every version, so a mapping set here applies to all of them.`}
        />
      )}
      <Alert
        type="info"
        title="Map each field's values to ontology terms. Suggestions are never used until confirmed."
        action={valueMap.recorded && (
          <Button size="small" loading={suggesting} onClick={() => void suggestAll()}>Suggest all</Button>
        )}
      />
      {valueMap.recorded === false && (
        <Space size={8}>
          <Text type="secondary">Values not recorded yet — refresh this dataset's metadata.</Text>
          <StoreRefreshButton dataset={dataset} store={store ? { id: store, is_active: false } : undefined} onRefreshed={() => void onChanged?.()} />
        </Space>
      )}
      {mapError && <Text type="danger">{`Value map: ${mapError}`}</Text>}

      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <Card size="small" style={{ width: 220, flex: 'none' }} styles={{ body: { padding: '4px 0' } }}>
          <Text type="secondary" style={GROUP}>Bound fields</Text>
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
          {unbound.length > 0 && <Text type="secondary" style={GROUP}>Not bound</Text>}
          {unbound.map((f) => (
            <div key={f.key} data-testid={`ontology-field-${f.key}`} style={ITEM}>
              <Text type="secondary">{f.label}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>set on Fields tab</Text>
            </div>
          ))}
        </Card>

        <div style={{ flex: 1, minWidth: 0 }}>
          {shown && (
            <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
              <Card size="small">
                <Title level={5} style={{ margin: 0 }} data-testid="ontology-pane-title">{labelOf(shown.field)}</Title>
                <div style={{ marginBottom: 10 }}><Source map={shown} /></div>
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
