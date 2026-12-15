import { useCallback, useEffect, useMemo, useRef, useState, type HTMLAttributes } from 'react'
import { Button, Card, Checkbox, Input, Space, Table, Tag, Typography, message } from 'antd'
import BindingPicker from '../BindingPicker'
import { bindingState, isHarvested, usedBy } from '../filterMapping'
import MapHistoryCard from '../MapHistoryCard'
import { DANGER, plural } from '../statusIcons'
import StoreRefreshButton from '../StoreRefreshButton'
import { otherColumns } from '../tagMapping'
import { useAdminContext } from '../useAdminData'
import ValueMapTable from '../ValueMapTable'
import { getValueMap, runSuggestions } from '../valueMapApi'
import type { AdminDataset, AdminField, FieldBinding, FieldMap, ObsColumn, ValueMap } from '../types'

const { Text } = Typography

const PREVIEW = 20

function Values({ values }: { values: string[] | null | undefined }) {
  const [all, setAll] = useState(false)
  if (!values || values.length === 0) return <Text type="secondary">—</Text>
  const shown = all ? values : values.slice(0, PREVIEW)
  return (
    <span>
      {shown.map((v) => (
        <Tag key={v} style={{ marginBottom: 4 }}>{v}</Tag>
      ))}
      {values.length > PREVIEW && (
        <a onClick={() => setAll((x) => !x)}>{all ? 'show fewer' : `show all (${values.length})`}</a>
      )}
    </span>
  )
}

function ColumnLine({ column }: { column: ObsColumn }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ marginBottom: 4 }}>
        <Text code>{column.name}</Text>{' '}
        <Text type="secondary" style={{ fontSize: 12 }}>
          {column.dtype}
          {column.cardinality != null && ` · ${plural(column.cardinality, 'value')}`}
        </Text>
      </div>
      <Values values={column.values} />
    </div>
  )
}

/** Why auto found nothing: the canonical column is held by another field, or cannot feed one. */
function CanonicalNote({ dataset, field }: { dataset: AdminDataset; field: AdminField }) {
  const { fields } = useAdminContext()
  const canonical = dataset.metadata?.obs_columns?.find((c) => c.name === field.canonical)
  if (!canonical) return null
  const other = usedBy(dataset, fields, canonical.name, field.key)
  return (
    <>
      {' '}<Text code>{field.canonical}</Text>{' '}
      {other ? `is used by ${other}.` : 'has no recorded values (over 1,000 categories or not categorical).'}
    </>
  )
}

/** What feeds a field: the column's values, the constant, or why nothing does. */
function FieldValues({ dataset, field, binding }: { dataset: AdminDataset; field: AdminField; binding: FieldBinding }) {
  const isFilter = !!field.filter?.enabled
  const state = bindingState(dataset, field, binding)
  switch (state.kind) {
    case 'auto':
    case 'set':
      return <ColumnLine column={state.column} />
    case 'constant':
      return (
        <span>
          <Tag color="gold">constant</Tag>
          <Text type="secondary">every cell:</Text> <Tag>{state.value}</Tag>
        </span>
      )
    case 'none':
      return <Text type="secondary">Blocked: this dataset has no {field.label}{isFilter ? ' filter' : ''}.</Text>
    case 'missing':
      // A turned-on filter (or a column binding with no column) needs a column; other fields may go without.
      return isFilter || binding.state === 'column' ? (
        <Text type="warning">
          Choose a column.
          <CanonicalNote dataset={dataset} field={field} />
        </Text>
      ) : (
        <Text type="secondary">
          —
          <CanonicalNote dataset={dataset} field={field} />
        </Text>
      )
    case 'broken':
      return (
        <Text style={{ color: DANGER }}>
          Column <Text code>{state.name}</Text>{' '}
          {state.problem === 'missing'
            ? 'is missing in this store.'
            : 'has no recorded values (over 1,000 categories or not categorical).'}
        </Text>
      )
    default:
      return null
  }
}

function FilterTag({ field }: { field: AdminField }) {
  if (!field.filter) return null
  return field.filter.enabled
    ? <Tag color="green">filter</Tag>
    : <Tag>filter (off)</Tag>
}

/** "2 of 5 mapped" (confirmed), then a tag for each count above zero. */
function MapSummary({ map }: { map: FieldMap }) {
  const { counts } = map
  const total = map.values.length
  const tags: Array<[number, string, string | undefined]> = [
    [counts.suggested, 'suggested', 'blue'],
    [counts.unmapped, 'unmapped', undefined],
    [counts.flagged, 'flagged', 'orange'],
    [map.orphaned.length, 'orphaned', undefined],
  ]
  return (
    <span>
      <Text type={total > 0 && counts.mapped === total ? 'success' : undefined}>{`${counts.mapped} of ${total} mapped`}</Text>{' '}
      {tags.filter(([n]) => n > 0).map(([n, word, color]) => (
        <Tag key={word} color={color}>{`${n} ${word}`}</Tag>
      ))}
    </span>
  )
}

interface FieldRow {
  field: AdminField
  binding: FieldBinding
}

/**
 * One dataset's fields: where each field's values come from (the single-dataset
 * version of a row in the Mapping grid on the Fields page), then the columns no
 * field uses.
 */
export default function FieldsTab({ dataset }: { dataset: AdminDataset }) {
  const { fields, reload } = useAdminContext()
  const [query, setQuery] = useState('')
  const [categoricalOnly, setCategoricalOnly] = useState(true)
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
      const map = await getValueMap(dataset.slug)
      if (latestLoad.current !== id) return
      setValueMap(map)
      setMapError(null)
    } catch (e) {
      if (latestLoad.current === id) setMapError(e instanceof Error ? e.message : String(e))
    }
  }, [dataset.slug])
  const mapChanged = useCallback(async () => {
    await loadMap()
    setHistoryTick((n) => n + 1)
  }, [loadMap])
  // A binding change or metadata refresh hands over a new dataset: its map may differ.
  useEffect(() => {
    void loadMap()
  }, [dataset, loadMap])
  // Before values are recorded a column field lists none, so only constants can be mapped.
  const maps = useMemo(
    () => new Map((valueMap?.fields ?? []).filter((m) => valueMap?.recorded || m.constant != null).map((m) => [m.field, m])),
    [valueMap],
  )

  const suggestAll = async () => {
    setSuggesting(true)
    try {
      await runSuggestions(dataset.slug, null)
      await mapChanged()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSuggesting(false)
    }
  }

  // The server lists bindings in field order: filters by filter order, then the rest by key.
  const rows: FieldRow[] = useMemo(() => {
    const byKey = new Map(fields.map((f) => [f.key, f]))
    return (dataset.bindings ?? []).flatMap((binding) => {
      const field = byKey.get(binding.field)
      return field ? [{ field, binding }] : []
    })
  }, [dataset, fields])
  const others = useMemo(() => otherColumns(dataset), [dataset])

  // Constants need no column facts, so the fields stay editable before a harvest; only the columns wait for one.
  const harvested = isHarvested(dataset) && dataset.metadata?.obs_columns != null
  if (!harvested && rows.length === 0) return <p>Not harvested yet</p>

  const q = query.trim().toLowerCase()
  const shownOthers = others.filter(
    (c) => (!categoricalOnly || c.dtype === 'categorical') && (!q || c.name.toLowerCase().includes(q)),
  )

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        size="small"
        title={
          <span>
            Fields{' '}
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Where each field's values come from in this dataset. Changes save immediately.
            </Text>
          </span>
        }
        extra={valueMap?.recorded && (
          <Button size="small" loading={suggesting} onClick={() => void suggestAll()}>
            Suggest all
          </Button>
        )}
        styles={{ body: { padding: 0 } }}
      >
        {valueMap?.recorded === false && (
          <Space size={8} style={{ padding: '8px 12px' }}>
            <Text type="secondary">Values not recorded yet — refresh this dataset's metadata.</Text>
            <StoreRefreshButton dataset={dataset} />
          </Space>
        )}
        {mapError && (
          <div style={{ padding: '8px 12px' }}>
            <Text type="danger">{`Value map: ${mapError}`}</Text>
          </div>
        )}
        <Table<FieldRow>
          size="small"
          rowKey={(r) => r.field.key}
          dataSource={rows}
          pagination={false}
          onRow={(r) => ({ 'data-testid': `field-${r.field.key}` }) as HTMLAttributes<HTMLElement>}
          expandable={{
            rowExpandable: (r) => maps.has(r.field.key),
            expandedRowRender: (r) => {
              const map = maps.get(r.field.key)
              return map ? <ValueMapTable slug={dataset.slug} map={map} onChanged={mapChanged} /> : null
            },
          }}
          columns={[
            {
              title: 'Field',
              key: 'field',
              width: 190,
              render: (_, r) => (
                <span>
                  <Text strong>{r.field.label}</Text> <FilterTag field={r.field} />
                </span>
              ),
            },
            {
              title: 'Source',
              key: 'source',
              width: 300,
              render: (_, r) => (
                <BindingPicker dataset={dataset} field={r.field} binding={r.binding} onSaved={() => reload()} />
              ),
            },
            {
              title: 'Values',
              key: 'values',
              render: (_, r) => <FieldValues dataset={dataset} field={r.field} binding={r.binding} />,
            },
            {
              title: 'Mapping',
              key: 'mapping',
              width: 280,
              render: (_, r) => {
                const map = maps.get(r.field.key)
                return map ? <MapSummary map={map} /> : null
              },
            },
          ]}
        />
      </Card>

      {valueMap?.recorded && (
        <MapHistoryCard
          slug={dataset.slug}
          fields={rows.filter((r) => maps.has(r.field.key)).map((r) => ({ key: r.field.key, label: r.field.label }))}
          refresh={historyTick}
          onChanged={loadMap}
        />
      )}

      <Card
        size="small"
        title={harvested ? `Other columns · ${shownOthers.length} of ${others.length}` : 'Other columns'}
        extra={harvested && (
          <Space wrap>
            <Checkbox checked={categoricalOnly} onChange={(e) => setCategoricalOnly(e.target.checked)} aria-label="Categorical only">
              Categorical only
            </Checkbox>
            <Input.Search placeholder="Search columns" allowClear size="small" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 200 }} />
          </Space>
        )}
        styles={{ body: { padding: 0 } }}
      >
        <div data-testid="other-columns">
          {harvested ? (
            <Table<ObsColumn>
              size="small"
              rowKey="name"
              dataSource={shownOthers}
              pagination={{ pageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
              columns={[
                { title: 'Column', key: 'name', width: 220, render: (_, c) => <Text code>{c.name}</Text> },
                { title: 'Type', key: 'dtype', width: 110, render: (_, c) => <Text type="secondary">{c.dtype}</Text> },
                { title: 'Values', key: 'values', render: (_, c) => <Values values={c.values} /> },
              ]}
            />
          ) : (
            <p style={{ margin: 12 }}>Not harvested yet</p>
          )}
        </div>
      </Card>
    </Space>
  )
}
