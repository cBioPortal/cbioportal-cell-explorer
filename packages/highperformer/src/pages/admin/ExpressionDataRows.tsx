import { useEffect, useState, type ReactNode } from 'react'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { Button, Input, Select, Space, Tag, Tooltip, Typography, message } from 'antd'
import { clearDescriptor, setDescriptor, type DescriptorName } from './descriptorsApi'
import type { AdminStore } from './storesApi'

const { Text } = Typography
const INDEX = '__var_index__'
const INDEX_LABEL = 'Gene IDs (var index)'

const VALUE_TYPES: Record<string, string> = {
  raw_counts: 'Raw counts',
  log_normalized: 'Log-normalized',
  normalized: 'Normalized (not log)',
  scaled: 'Scaled (z-scores)',
  unknown: 'Unknown',
}
const GENE_ID_TYPES: Record<string, string> = { ensembl: 'Ensembl', symbol: 'Gene symbols', other: 'Other', unknown: 'Unknown' }

const ROWS: { name: DescriptorName; label: string; help: string }[] = [
  {
    name: 'x_value_type',
    label: 'Expression values',
    help: 'Type of values stored in the expression matrix (X). The chat assistant uses this to interpret expression levels.',
  },
  {
    name: 'gene_symbol_column',
    label: 'Gene names from',
    help: 'Gene metadata (var) column containing gene symbols, e.g. CD3E. Used for gene search, plot labels, the chat assistant and MCP.',
  },
  { name: 'gene_id_type', label: 'Gene IDs', help: 'Identifier type of the gene index (var_names).' },
  { name: 'gene_reference', label: 'Gene annotation', help: 'Gene annotation release to which the gene identifiers refer.' },
]

/** Readable text for a stored value. */
function readable(name: DescriptorName, v: unknown): string {
  if (name === 'gene_symbol_column') return v == null ? INDEX_LABEL : `${v} column`
  const s = String(v)
  if (name === 'x_value_type') return VALUE_TYPES[s] ?? s
  if (name === 'gene_id_type') return GENE_ID_TYPES[s] ?? s
  if (s === 'unknown') return 'Unknown'
  return s.startsWith('cellxgene:') ? `CELLxGENE schema ${s.slice('cellxgene:'.length)}` : s
}

function Value({ name, v }: { name: DescriptorName; v: unknown }) {
  if (name === 'gene_symbol_column' && v != null) {
    return (
      <>
        <Text code>{String(v)}</Text> column
      </>
    )
  }
  return <>{readable(name, v)}</>
}

function ReferenceInput({ label, value, disabled, onSave }: { label: string; value: string; disabled: boolean; onSave: (v: string) => Promise<boolean> }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => {
    const t = text.trim()
    if (!t) setText(value)
    else if (t !== value) void onSave(t).then((ok) => ok || setText(value))
  }
  return (
    <Input
      size="small"
      style={{ width: 240, maxWidth: '100%' }}
      aria-label={label}
      value={text}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onPressEnter={commit}
      onBlur={commit}
    />
  )
}

/**
 * The four per-store expression-data facts as rows for the Contents card,
 * plus the Edit/Done button for the card header (null when there is nothing to edit).
 */
export function useExpressionDataRows(
  slug: string,
  store: AdminStore,
  onChanged: (store: AdminStore) => void,
): { items: { key: string; label: ReactNode; children: ReactNode }[]; editButton: ReactNode } {
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const d = store.descriptors

  /** True when the change went through; a refusal shows the backend's reason and keeps the stored value. */
  const run = async (action: () => Promise<AdminStore>): Promise<boolean> => {
    setBusy(true)
    try {
      onChanged(await action())
      return true
    } catch (e) {
      message.error((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const save = (name: DescriptorName, value: unknown) => run(() => setDescriptor(slug, store.id, name, value))
  const heading = (label: string, helpText: string): ReactNode => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {label}
      <Tooltip title={helpText}>
        <QuestionCircleOutlined
          aria-label={`About ${label}`}
          role="img"
          tabIndex={0}
          style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12, cursor: 'help' }}
        />
      </Tooltip>
    </span>
  )

  const control = (name: DescriptorName, label: string): ReactNode => {
    if (!d) return null
    const value = d.effective[name]
    if (name === 'gene_reference') {
      return <ReferenceInput label={label} value={String(value)} disabled={busy} onSave={(v) => save(name, v)} />
    }
    const columns = store.metadata?.var_columns ?? []
    const options =
      name === 'gene_symbol_column'
        ? [{ value: INDEX, label: INDEX_LABEL }, ...columns.map((c) => ({ value: c, label: c }))]
        : Object.entries(name === 'x_value_type' ? VALUE_TYPES : GENE_ID_TYPES)
            .filter(([v]) => v !== 'unknown')
            .map(([v, l]) => ({ value: v, label: l }))
    const current = name === 'gene_symbol_column' ? (value == null ? INDEX : String(value)) : String(value)
    return (
      <Select
        size="small"
        style={{ width: 240, maxWidth: '100%' }}
        aria-label={label}
        value={current}
        disabled={busy}
        options={options}
        onChange={(v) => save(name, name === 'gene_symbol_column' && v === INDEX ? null : v)}
      />
    )
  }

  const items = ROWS.map(({ name, label, help: helpText }) => {
    if (!d) {
      return { key: name, label: heading(label, helpText), children: <Text type="secondary">— refresh metadata to detect</Text> }
    }
    const overridden = name in d.overrides
    const detectedKnown = d.detected != null
    const provenance = overridden
      ? `auto-detected: ${detectedKnown ? readable(name, d.detected![name]) : 'not yet'}`
      : detectedKnown
        ? 'auto-detected'
        : 'not detected yet — refresh metadata'
    return {
      key: name,
      label: heading(label, helpText),
      children: (
        <div style={{ display: 'block', width: '100%' }}>
          <Space wrap size={8}>
            {editing ? control(name, label) : !overridden && !detectedKnown ? 'Unknown' : <Value name={name} v={d.effective[name]} />}
            {overridden && <Tag color="blue">Set by admin</Tag>}
            <Text type="secondary" style={{ fontSize: 12 }}>{overridden ? provenance : `· ${provenance}`}</Text>
            {editing && overridden && (
              <Button
                size="small"
                type="link"
                aria-label={`Reset ${label}`}
                disabled={busy}
                onClick={() => run(() => clearDescriptor(slug, store.id, name))}
              >
                Reset
              </Button>
            )}
          </Space>
        </div>
      ),
    }
  })

  const editButton = d ? (
    <Button size="small" onClick={() => setEditing(!editing)}>
      {editing ? 'Done' : 'Edit'}
    </Button>
  ) : null

  return { items, editButton }
}
