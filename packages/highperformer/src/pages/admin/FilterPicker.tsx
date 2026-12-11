import type { CSSProperties } from 'react'
import { Button, Select, Space, Typography, message } from 'antd'
import { canEdit, filterState, isEligible, suggestionsFor, usedBy } from './filterMapping'
import { saveFacetColumns } from './saveFacetColumns'
import { DANGER, WARN, plural } from './statusIcons'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'
import { useAdminContext } from './useAdminData'

const { Text } = Typography

const AUTO = '__auto'
const NONE = '__none'

const LINE: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const POPUP_WIDTH = 360

/** A two-line option; both lines ellipsize and carry the full text as a tooltip. */
function OptionLabel({ main, sub }: { main: string; sub: string }) {
  return (
    <div>
      <div style={LINE} title={main}>{main}</div>
      <Text type="secondary" style={{ fontSize: 12, display: 'block', ...LINE }} title={sub}>{sub}</Text>
    </div>
  )
}

const valueNote = (c: ObsColumn) => {
  const n = c.cardinality ?? c.values?.length ?? 0
  return `${plural(n, 'value')} · ${(c.values ?? []).slice(0, 4).join(', ')}`
}

export default function FilterPicker({ dataset, facet }: { dataset: AdminDataset; facet: FacetDefinition }) {
  const { facets, filters, replaceDataset, saving: savingSlugs, setSaving } = useAdminContext()
  const saving = savingSlugs.has(dataset.slug)
  const editable = canEdit(dataset)
  const state = filterState(dataset, facet)
  const setting = dataset.facet_columns ?? {}
  const present = facet.key in setting
  const current = !present ? AUTO : setting[facet.key] === null ? NONE : (setting[facet.key] as string)

  const cols = dataset.metadata?.obs_columns ?? []
  const suggested = suggestionsFor(dataset, facet)
  const suggestedNames = new Set(suggested.map((c) => c.name))
  const others = cols.filter((c) => isEligible(c) && !suggestedNames.has(c.name))
  // Auto reads the canonical column only, never a suggestion or near miss.
  const autoColumn = cols.find(
    (c) => c.name === facet.canonical && isEligible(c) && usedBy(dataset, facets, c.name, facet.key, filters) == null,
  )

  const save = async (value: string) => {
    const next: Record<string, string | null> = { ...setting }
    if (value === AUTO) delete next[facet.key]
    else next[facet.key] = value === NONE ? null : value
    setSaving(dataset.slug, true)
    try {
      replaceDataset(await saveFacetColumns(dataset.slug, next))
      message.success('Saved · live for visitors on next page load')
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(dataset.slug, false)
    }
  }

  const columnOption = (c: ObsColumn) => {
    const other = usedBy(dataset, facets, c.name, facet.key, filters)
    return {
      value: c.name,
      search: c.name,
      disabled: other != null,
      label: <OptionLabel main={c.name} sub={other ? `used by ${other}` : valueNote(c)} />,
    }
  }

  const options = [
    {
      value: AUTO,
      search: 'Auto',
      label: <OptionLabel main="Auto" sub={autoColumn ? `currently ${autoColumn.name}` : 'nothing matches'} />,
    },
    ...(suggested.length ? [{ label: 'Suggested', options: suggested.map(columnOption) }] : []),
    ...(others.length ? [{ label: 'Other columns', options: others.map(columnOption) }] : []),
    {
      value: NONE,
      search: 'None',
      label: <OptionLabel main="None" sub={`block: this dataset gets no ${facet.label} filter`} />,
    },
  ]

  const closedLabel = () => {
    switch (state.kind) {
      case 'auto':
        return <span><Text type="secondary">Auto</Text> {state.column.name}</span>
      case 'set':
        return <span><Text strong>Set</Text> {state.column.name}</span>
      case 'none':
        return <Text type="secondary">None</Text>
      case 'broken':
        return <span><span style={{ color: DANGER }}>Broken</span> {state.name}</span>
      case 'missing':
        return <span style={{ color: WARN }}>Choose a column</span>
      default:
        return <Text type="secondary">Unknown</Text>
    }
  }

  const suggestion = state.kind === 'missing' || state.kind === 'broken' ? state.suggestion : null

  return (
    <Space orientation="vertical" size={4}>
      <Select
        aria-label={`${facet.label} column`}
        style={{ minWidth: 260 }}
        value={current}
        options={options}
        labelRender={closedLabel}
        popupMatchSelectWidth={POPUP_WIDTH}
        showSearch={{ optionFilterProp: 'search' }}
        disabled={!editable || saving}
        loading={saving}
        onChange={(v: string) => void save(v)}
      />
      {!editable && <Text type="secondary">Refresh this dataset's metadata to choose columns</Text>}
      {editable && suggestion && (
        <span>
          <Text type="secondary">
            Suggested: <code>{suggestion.name}</code> ({plural(suggestion.cardinality ?? suggestion.values?.length ?? 0, 'value')})
          </Text>{' '}
          <Button size="small" disabled={saving} onClick={() => void save(suggestion.name)}>Use</Button>
        </span>
      )}
      {/* Clearing needs no column facts, so this works before a refresh too. */}
      {present && (
        <Button type="link" size="small" style={{ padding: 0 }} disabled={saving} onClick={() => void save(AUTO)}>
          ↺ back to auto
        </Button>
      )}
    </Space>
  )
}
