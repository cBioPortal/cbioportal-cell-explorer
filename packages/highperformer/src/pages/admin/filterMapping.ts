import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

/**
 * What feeds a field in one dataset, read from the server-resolved binding:
 * auto (the canonical column), set (a column chosen by hand), constant, none
 * (blocked), missing (nothing feeds it yet) or broken (the chosen column cannot
 * be used: gone from the store or not categorical with recorded values).
 */
export type FilterState =
  | { kind: 'auto'; column: ObsColumn }
  | { kind: 'set'; column: ObsColumn }
  | { kind: 'constant'; value: string }
  | { kind: 'none' }
  | { kind: 'missing'; suggestion: ObsColumn | null }
  | { kind: 'broken'; name: string; problem: 'missing' | 'ineligible'; suggestion: ObsColumn | null }
  | { kind: 'unknown' }

type Named = Pick<AdminField, 'canonical' | 'suggested'>

const normalise = (name: string) => name.toLowerCase().replace(/[\s_-]/g, '')

/** Whether a column can feed a field: categorical with recorded values, not an ontology id. */
export const isEligible = (c: ObsColumn): boolean =>
  c.dtype === 'categorical' && c.values != null && !c.name.endsWith('_ontology_term_id')

/** Whether a harvest has succeeded; a failed first harvest has no columns to judge. */
export const isHarvested = (d: AdminDataset): boolean => d.metadata != null && d.metadata.fetched_at !== null

/** Whether the dataset's columns are known and at least one could be picked for a field. */
export function canEdit(d: AdminDataset): boolean {
  const cols = d.metadata?.obs_columns
  if (!cols) return false
  return cols.some((c) => c.dtype !== 'string' || c.values != null)
}

/** The filter fields that are turned on, in filter order. */
export function enabledFilters(fields: AdminField[]): AdminField[] {
  return fields.filter((f) => f.filter?.enabled).sort((a, b) => a.filter!.order - b.filter!.order)
}

export const bindingFor = (d: AdminDataset, key: string): FieldBinding | undefined =>
  d.bindings?.find((b) => b.field === key)

/** Eligible columns whose name equals a field's canonical or suggested name once normalised. */
export function suggestionsFor(d: AdminDataset, f: Named): ObsColumn[] {
  const wanted = new Set([f.canonical, ...f.suggested].map(normalise))
  const matches = (d.metadata?.obs_columns ?? []).filter(
    (c) => isEligible(c) && c.name !== f.canonical && wanted.has(normalise(c.name)),
  )
  const rank = (c: ObsColumn) => f.suggested.indexOf(c.name)
  const exact = matches.filter((c) => rank(c) >= 0).sort((a, b) => rank(a) - rank(b))
  const rest = matches.filter((c) => rank(c) < 0).sort((a, b) => a.name.localeCompare(b.name))
  return [...exact, ...rest]
}

/** The state of one binding, whether or not the dataset's harvest succeeded. */
export function bindingState(d: AdminDataset, f: Named & Pick<AdminField, 'key'>, b: FieldBinding): FilterState {
  const cols = d.metadata?.obs_columns ?? []
  // A column another field's binding holds (a turned-off filter's included) is never suggested.
  const held = (name: string) => !!d.bindings?.some((x) => x.field !== f.key && x.column === name)
  const suggestion = () => suggestionsFor(d, f).find((c) => !held(c.name)) ?? null
  const column = (name: string): ObsColumn =>
    cols.find((c) => c.name === name) ?? { name, dtype: 'string', values: b.values }
  switch (b.state) {
    case 'auto':
      return b.column ? { kind: 'auto', column: column(b.column) } : { kind: 'missing', suggestion: suggestion() }
    case 'column':
      if (b.column == null) return { kind: 'missing', suggestion: suggestion() }
      if (b.problem) return { kind: 'broken', name: b.column, problem: b.problem, suggestion: suggestion() }
      return { kind: 'set', column: column(b.column) }
    case 'constant':
      return { kind: 'constant', value: b.constant ?? '' }
    case 'none':
      return { kind: 'none' }
  }
}

/** A field's state in a dataset; unknown until a harvest has succeeded. */
export function filterState(d: AdminDataset, f: Named & Pick<AdminField, 'key'>): FilterState {
  if (!d.metadata?.obs_columns || !isHarvested(d)) return { kind: 'unknown' }
  const b = bindingFor(d, f.key)
  return b ? bindingState(d, f, b) : { kind: 'unknown' }
}

export interface FilterCoverage {
  fed: number
  known: number
  /** Set by hand: a chosen column or a constant. */
  set: number
  none: number
  broken: number
}

export function filterCoverage(datasets: AdminDataset[], filters: AdminField[]): Record<string, FilterCoverage> {
  const out: Record<string, FilterCoverage> = Object.fromEntries(
    filters.map((f) => [f.key, { fed: 0, known: 0, set: 0, none: 0, broken: 0 }]),
  )
  for (const d of datasets) {
    if (!d.metadata?.obs_columns || !isHarvested(d)) continue
    for (const f of filters) {
      const c = out[f.key]
      const s = filterState(d, f)
      c.known += 1
      if (s.kind === 'auto' || s.kind === 'set' || s.kind === 'constant') c.fed += 1
      if (s.kind === 'set' || s.kind === 'constant') c.set += 1
      if (s.kind === 'none') c.none += 1
      if (s.kind === 'broken') c.broken += 1
    }
  }
  return out
}

export function needsAttention(d: AdminDataset, filters: AdminField[]): boolean {
  return filters.some((f) => {
    const k = filterState(d, f).kind
    return k === 'missing' || k === 'broken'
  })
}

/**
 * Label of another field whose binding holds this column, if any; a turned-off
 * filter reads "<Label> (off)".
 */
export function usedBy(d: AdminDataset, fields: AdminField[], column: string, exceptKey: string): string | null {
  const b = d.bindings?.find((x) => x.field !== exceptKey && x.column === column)
  if (!b) return null
  const f = fields.find((x) => x.key === b.field)
  const label = f?.label ?? b.field
  return f?.filter && !f.filter.enabled ? `${label} (off)` : label
}
