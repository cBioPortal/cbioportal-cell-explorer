import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { versionName } from './versions'
import { Button, Input, Select, Space, Typography, message } from 'antd'
import { setBinding } from './bindingsApi'
import { bindingState, canEdit, isEligible, suggestionsFor, usedBy } from './filterMapping'
import { DANGER, WARN, plural } from './statusIcons'
import type { AdminDataset, AdminField, BindingUpdate, FieldBinding, ObsColumn } from './types'
import { useAdminContext } from './useAdminData'
import TermPicker from './TermPicker'
import type { MapEntry } from './types'

const { Text } = Typography

const AUTO = '__auto'
const NONE = '__none'
const CONSTANT = '__constant'
const CONSTANT_MAX = 200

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

interface Props {
  dataset: AdminDataset
  field: AdminField
  binding: FieldBinding
  /** A draft store's id: the link saves to that draft only. Absent for the live store. */
  store?: string
  /** The store's version, for the saved message; with `store`. */
  version?: number
  /** Called after a successful save; the picker stays locked until it settles (e.g. a reload). */
  onSaved: (binding: FieldBinding) => void | Promise<void>
}

/** Where one field's values come from in one dataset: Auto, a column, a constant, or None. */
export default function BindingPicker({ dataset, field, binding, store, version, onSaved }: Props) {
  const { fields, saving: savingSlugs, setSaving } = useAdminContext()
  const saving = savingSlugs.has(dataset.slug)
  const editable = canEdit(dataset)
  const state = bindingState(dataset, field, binding)
  const isFilter = !!field.filter?.enabled

  // Choosing Constant… opens the input; nothing is saved until a value is entered.
  const [editingConstant, setEditingConstant] = useState(false)
  const [draft, setDraft] = useState(binding.constant ?? '')
  const inFlight = useRef(false)
  // The constant last sent, so Enter followed by blur saves once.
  const submitted = useRef<string | null>(null)
  useEffect(() => {
    submitted.current = null
    setDraft(binding.constant ?? '')
    if (binding.state === 'constant') setEditingConstant(false)
  }, [binding.state, binding.constant])

  const current =
    editingConstant || binding.state === 'constant' ? CONSTANT
      : binding.state === 'auto' ? AUTO
        : binding.state === 'none' ? NONE
          : (binding.column ?? NONE)

  const cols = dataset.metadata?.obs_columns ?? []
  const suggested = editable ? suggestionsFor(dataset, field) : []
  const suggestedNames = new Set(suggested.map((c) => c.name))
  const others = editable ? cols.filter((c) => isEligible(c) && !suggestedNames.has(c.name)) : []
  // Auto reads the canonical column only, never a suggestion or near miss.
  const autoColumn =
    binding.state === 'auto'
      ? binding.column
      : (cols.find((c) => c.name === field.canonical && isEligible(c) && usedBy(dataset, fields, c.name, field.key) == null)?.name ?? null)

  /** Resolves true when saved; a failure shows the server's message and leaves the binding as it was. */
  const save = async (body: BindingUpdate): Promise<boolean> => {
    if (inFlight.current) return false
    inFlight.current = true
    setSaving(dataset.slug, true)
    try {
      const saved = await setBinding(dataset.slug, field.key, body, store)
      message.success(store ? `Saved to ${versionName(version)}` : 'Saved · live for visitors on next page load')
      try {
        await onSaved(saved)
      } catch (e) {
        message.warning(`Saved, but reloading failed: ${e instanceof Error ? e.message : String(e)}`)
      }
      return true
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      inFlight.current = false
      setSaving(dataset.slug, false)
    }
  }

  const choose = (value: string) => {
    submitted.current = null
    if (value === CONSTANT) {
      setEditingConstant(true)
      return
    }
    setEditingConstant(false)
    if (value === AUTO) void save({ state: 'auto' })
    else if (value === NONE) void save({ state: 'none' })
    else void save({ state: 'column', column: value })
  }

  // On a field with terms the constant is a picked term: the server stores its label and confirms the mapping.
  const picksTerm = !!field.has_terms
  const pickTerm = (term: string) => {
    if (binding.state === 'constant' && term === binding.constant_term) return
    void save({ state: 'constant', term })
  }
  const constantEntry: MapEntry | null =
    binding.state === 'constant' && binding.constant_term
      ? {
          target: binding.constant_term, label: binding.constant, status: 'confirmed', source: null,
          release: null, flag: null, replaced_by: null, updated_by: '', updated_at: '',
        }
      : null

  const commitConstant = () => {
    const value = draft.trim()
    if (!value) {
      // Blank never saves: a new constant is abandoned, an existing one restored.
      if (binding.state !== 'constant') setEditingConstant(false)
      setDraft(binding.constant ?? '')
      return
    }
    if ((binding.state === 'constant' && value === binding.constant) || value === submitted.current) return
    submitted.current = value
    void save({ state: 'constant', constant: value }).then((ok) => {
      if (!ok) submitted.current = null
    })
  }

  const columnOption = (c: ObsColumn) => {
    const other = usedBy(dataset, fields, c.name, field.key)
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
      label: <OptionLabel main="Auto" sub={autoColumn ? `currently ${autoColumn}` : 'no column'} />,
    },
    ...(suggested.length ? [{ label: 'Suggested', options: suggested.map(columnOption) }] : []),
    ...(others.length ? [{ label: 'Other columns', options: others.map(columnOption) }] : []),
    {
      value: CONSTANT,
      search: 'Constant',
      label: <OptionLabel main="Constant…" sub="one value for every cell" />,
    },
    {
      value: NONE,
      search: 'None',
      label: <OptionLabel main="None" sub={`block: this dataset gets no ${field.label}`} />,
    },
  ]

  const closedLabel = () => {
    if (editingConstant) return <Text strong>Constant</Text>
    switch (state.kind) {
      case 'auto':
        return <span><Text type="secondary">Auto</Text> {state.column.name}</span>
      case 'set':
        return <span><Text strong>Set</Text> {state.column.name}</span>
      case 'constant':
        return <Text strong>Constant</Text>
      case 'none':
        return <Text type="secondary">None</Text>
      case 'broken':
        return <span><span style={{ color: DANGER }}>Broken</span> {state.name}</span>
      case 'missing':
        // Only a turned-on filter (or a column binding with no column) needs a column; other fields may have none.
        return isFilter || binding.state === 'column'
          ? <span style={{ color: WARN }}>Choose a column</span>
          : <span><Text type="secondary">Auto</Text> <Text type="secondary" italic>no column</Text></span>
      default:
        return <Text type="secondary">Unknown</Text>
    }
  }

  const suggestion = state.kind === 'missing' || state.kind === 'broken' ? state.suggestion : null
  const showConstant = editingConstant || binding.state === 'constant'

  return (
    <Space orientation="vertical" size={4}>
      <Space size={8} wrap>
        <Select
          aria-label={`${field.label} source`}
          style={{ minWidth: 220 }}
          value={current}
          options={options}
          labelRender={closedLabel}
          popupMatchSelectWidth={POPUP_WIDTH}
          showSearch={{ optionFilterProp: 'search' }}
          disabled={saving}
          loading={saving}
          onChange={(v: string) => choose(v)}
        />
        {showConstant && picksTerm && (
          <TermPicker
            field={field.key}
            name={`${field.label} constant`}
            ontologies={field.ontologies}
            placeholders={field.placeholders}
            entry={constantEntry}
            disabled={saving}
            autoFocus={editingConstant}
            // Leaving without a pick abandons a new constant.
            onBlur={() => { if (binding.state !== 'constant') setEditingConstant(false) }}
            onPick={pickTerm}
          />
        )}
        {showConstant && !picksTerm && (
          <Input
            aria-label={`${field.label} constant`}
            placeholder="Value for every cell"
            style={{ width: 180 }}
            maxLength={CONSTANT_MAX}
            autoFocus={editingConstant}
            disabled={saving}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPressEnter={commitConstant}
            onBlur={commitConstant}
          />
        )}
      </Space>
      {picksTerm && binding.state === 'constant' && !binding.constant_term && (
        <Text type="secondary">every cell: {binding.constant} · pick a term to replace it</Text>
      )}
      {!editable && <Text type="secondary">Refresh this dataset's metadata to choose columns</Text>}
      {editable && suggestion && (
        <span>
          <Text type="secondary">
            Suggested: <code>{suggestion.name}</code> ({plural(suggestion.cardinality ?? suggestion.values?.length ?? 0, 'value')})
          </Text>{' '}
          <Button size="small" disabled={saving} onClick={() => void save({ state: 'column', column: suggestion.name })}>Use</Button>
        </span>
      )}
      {binding.state !== 'auto' && (
        <Button type="link" size="small" style={{ padding: 0 }} disabled={saving} onClick={() => { setEditingConstant(false); void save({ state: 'auto' }) }}>
          ↺ back to auto
        </Button>
      )}
    </Space>
  )
}
