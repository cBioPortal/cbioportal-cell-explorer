import type { AdminDataset, AdminFilter, FacetDefinition, ObsColumn } from './types'

export type FilterState =
  | { kind: 'auto'; column: ObsColumn }
  | { kind: 'set'; column: ObsColumn }
  | { kind: 'none' }
  | { kind: 'missing'; suggestion: ObsColumn | null }
  | { kind: 'broken'; name: string; suggestion: ObsColumn | null }
  | { kind: 'unknown' }

const normalise = (name: string) => name.toLowerCase().replace(/[\s_-]/g, '')

export const isEligible = (c: ObsColumn): boolean => c.dtype === 'categorical' && c.values != null

/** Whether a harvest has succeeded; a failed first harvest has no columns to judge. */
export const isHarvested = (d: AdminDataset): boolean => d.metadata != null && d.metadata.fetched_at !== null

/** Whether the dataset's columns are known and at least one could be picked for a filter. */
export function canEdit(d: AdminDataset): boolean {
  const cols = d.metadata?.obs_columns
  if (!cols) return false
  return cols.some((c) => c.dtype !== 'string' || c.values != null)
}

/** Eligible columns whose name equals a filter's canonical or suggested name once normalised. */
export function suggestionsFor(d: AdminDataset, f: FacetDefinition): ObsColumn[] {
  const wanted = new Set([f.canonical, ...f.suggested].map(normalise))
  const matches = (d.metadata?.obs_columns ?? []).filter(
    (c) => isEligible(c) && c.name !== f.canonical && wanted.has(normalise(c.name)),
  )
  const rank = (c: ObsColumn) => f.suggested.indexOf(c.name)
  const exact = matches.filter((c) => rank(c) >= 0).sort((a, b) => rank(a) - rank(b))
  const rest = matches.filter((c) => rank(c) < 0).sort((a, b) => a.name.localeCompare(b.name))
  return [...exact, ...rest]
}

export function filterState(d: AdminDataset, f: FacetDefinition): FilterState {
  const cols = d.metadata?.obs_columns
  if (!cols || !isHarvested(d)) return { kind: 'unknown' }
  const tagged = cols.find((c) => c.facet === f.key)
  const setting = d.facet_columns ?? {}
  // A column stored for another filter stays owned by it, even when that filter is turned off and tags nothing.
  const heldElsewhere = new Set(Object.entries(setting).filter(([k, v]) => k !== f.key && v != null).map(([, v]) => v))
  const suggestion =
    suggestionsFor(d, f).find((c) => (c.facet == null || c.facet === f.key) && !heldElsewhere.has(c.name)) ?? null
  if (!(f.key in setting)) return tagged ? { kind: 'auto', column: tagged } : { kind: 'missing', suggestion }
  const chosen = setting[f.key]
  if (chosen === null) return { kind: 'none' }
  if (tagged && tagged.name === chosen) return { kind: 'set', column: tagged }
  return { kind: 'broken', name: chosen, suggestion }
}

export interface FilterCoverage {
  fed: number
  known: number
  set: number
  none: number
  broken: number
}

export function filterCoverage(datasets: AdminDataset[], facets: FacetDefinition[]): Record<string, FilterCoverage> {
  const out: Record<string, FilterCoverage> = Object.fromEntries(
    facets.map((f) => [f.key, { fed: 0, known: 0, set: 0, none: 0, broken: 0 }]),
  )
  for (const d of datasets) {
    if (!d.metadata?.obs_columns || !isHarvested(d)) continue
    for (const f of facets) {
      const c = out[f.key]
      const s = filterState(d, f)
      c.known += 1
      if (s.kind === 'auto' || s.kind === 'set') c.fed += 1
      if (s.kind === 'set') c.set += 1
      if (s.kind === 'none') c.none += 1
      if (s.kind === 'broken') c.broken += 1
    }
  }
  return out
}

export function needsAttention(d: AdminDataset, facets: FacetDefinition[]): boolean {
  return facets.some((f) => {
    const k = filterState(d, f).kind
    return k === 'missing' || k === 'broken'
  })
}

/**
 * Label of another filter that this column already feeds, if any. A column stored for a turned-off
 * filter (which tags nothing) is still owned by it: "<Label> (off)". Pass `filters` to see those.
 */
export function usedBy(
  d: AdminDataset,
  facets: FacetDefinition[],
  column: string,
  exceptKey: string,
  filters: AdminFilter[] = [],
): string | null {
  const c = d.metadata?.obs_columns?.find((x) => x.name === column)
  if (c?.facet && c.facet !== exceptKey) {
    const label = facets.find((f) => f.key === c.facet)?.label
    if (label) return label
  }
  const off = filters.find((f) => !f.enabled && f.key !== exceptKey && d.facet_columns?.[f.key] === column)
  return off ? `${off.label} (off)` : null
}
