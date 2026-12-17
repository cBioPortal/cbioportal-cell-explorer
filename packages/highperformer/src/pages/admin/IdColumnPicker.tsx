import { useRef } from 'react'
import { Select, Typography, message } from 'antd'
import { setIdColumn } from './bindingsApi'
import { WARN } from './statusIcons'
import type { AdminDataset, AdminField, FieldBinding } from './types'
import { useAdminContext } from './useAdminData'
import { versionName } from './versions'

const { Text } = Typography

interface Props {
  dataset: AdminDataset
  field: AdminField
  binding: FieldBinding
  /** A draft store's id: saves to that draft only. Absent for the live store. */
  store?: string
  /** The store's version, for the saved message; with `store`. */
  version?: number
  onSaved: (binding: FieldBinding) => void | Promise<void>
}

/** The optional column of ontology IDs for a field that reads from a column and has an ontology; a dash otherwise. */
export default function IdColumnPicker({ dataset, field, binding, store, version, onSaved }: Props) {
  const { saving: savingSlugs, setSaving } = useAdminContext()
  const inFlight = useRef(false)
  if (!binding.column || binding.problem != null || field.ontologies.length === 0) {
    return <Text type="secondary">—</Text>
  }
  const options = (dataset.metadata?.obs_columns ?? [])
    .filter((c) => c.dtype === 'categorical' && c.name !== binding.column)
    .map((c) => ({ value: c.name, label: c.name, title: c.name }))

  const save = async (column: string | null) => {
    if (inFlight.current) return
    inFlight.current = true
    setSaving(dataset.slug, true)
    try {
      const saved = await setIdColumn(dataset.slug, field.key, column, store)
      message.success(store ? `Saved to ${versionName(version)}` : 'Saved')
      try {
        await onSaved(saved)
      } catch (e) {
        message.warning(`Saved, but reloading failed: ${e instanceof Error ? e.message : String(e)}`)
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    } finally {
      inFlight.current = false
      setSaving(dataset.slug, false)
    }
  }

  return (
    <div>
      <Select
        size="small"
        style={{ width: 220, maxWidth: '100%' }}
        aria-label={`${field.label} IDs from`}
        placeholder="None"
        allowClear
        showSearch
        value={binding.id_column ?? undefined}
        options={options}
        disabled={savingSlugs.has(dataset.slug)}
        onChange={(v) => void save(v ?? null)}
      />
      {binding.id_problem === 'missing' && (
        <Text type="secondary" style={{ display: 'block', fontSize: 12, color: WARN }}>
          IDs column {binding.id_column} is missing in this version.
        </Text>
      )}
    </div>
  )
}
