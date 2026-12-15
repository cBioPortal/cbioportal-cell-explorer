import { suggestionsFor } from './filterMapping'
import type { AdminDataset, AdminField, ObsColumn } from './types'

/**
 * Column summaries across datasets. A column is "bound" in a dataset when a
 * field's resolved binding uses it (auto or chosen, with no problem); a "near
 * miss" is an unbound column suggested for a field (a hint only: it feeds
 * nothing until set); the rest are unbound.
 */

export interface ColumnSummary {
  name: string
  datasets: AdminDataset[]
  /** dtype, or "mixed" when datasets disagree; null when no dataset has the column. */
  kind: ObsColumn['dtype'] | 'mixed' | null
}

export interface NearMiss extends ColumnSummary {
  /** The field it is suggested for. */
  fieldLabel: string
  fieldKey: string
}

/** Columns a dataset's bindings use. A binding with a problem feeds nothing, so holds nothing here. */
export function boundColumns(d: AdminDataset): Set<string> {
  return new Set(
    (d.bindings ?? []).filter((b) => b.column != null && b.problem == null).map((b) => b.column as string),
  )
}

/** Unbound columns suggested for some field in this dataset, by column name. */
function suggestedIn(d: AdminDataset, fields: AdminField[]): Map<string, AdminField> {
  const bound = boundColumns(d)
  const out = new Map<string, AdminField>()
  for (const f of fields) {
    for (const column of suggestionsFor(d, f)) {
      if (!bound.has(column.name) && !out.has(column.name)) out.set(column.name, f)
    }
  }
  return out
}

function summaries(
  datasets: AdminDataset[],
  include: (d: AdminDataset, c: ObsColumn) => boolean,
): ColumnSummary[] {
  const byName = new Map<string, ColumnSummary>()
  for (const d of datasets) {
    for (const c of d.metadata?.obs_columns ?? []) {
      if (!include(d, c)) continue
      const s = byName.get(c.name)
      if (!s) byName.set(c.name, { name: c.name, datasets: [d], kind: c.dtype })
      else {
        s.datasets.push(d)
        if (s.kind !== c.dtype) s.kind = 'mixed'
      }
    }
  }
  return [...byName.values()].sort((a, b) => b.datasets.length - a.datasets.length || a.name.localeCompare(b.name))
}

/** Unbound columns suggested for a field, aggregated across datasets. */
export function nearMisses(datasets: AdminDataset[], fields: AdminField[]): NearMiss[] {
  const suggested = new Map(datasets.map((d) => [d, suggestedIn(d, fields)]))
  const out: NearMiss[] = []
  for (const s of summaries(datasets, (d, c) => suggested.get(d)!.has(c.name))) {
    const f = suggested.get(s.datasets[0])!.get(s.name)!
    out.push({ ...s, fieldLabel: f.label, fieldKey: f.key })
  }
  return out.sort((a, b) => a.fieldLabel.localeCompare(b.fieldLabel) || a.name.localeCompare(b.name))
}

/** The datasets in which a column is unbound, and its dtype there. */
export function unboundIn(datasets: AdminDataset[], name: string): ColumnSummary {
  const [s] = summaries(datasets, (d, c) => c.name === name && !boundColumns(d).has(name))
  return s ?? { name, datasets: [], kind: null }
}

/** One dataset's columns that no field uses. */
export function otherColumns(d: AdminDataset): ObsColumn[] {
  const bound = boundColumns(d)
  return (d.metadata?.obs_columns ?? []).filter((c) => !bound.has(c.name)).sort((a, b) => a.name.localeCompare(b.name))
}
