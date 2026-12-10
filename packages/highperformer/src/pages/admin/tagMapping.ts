import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

/**
 * How each dataset's columns feed the catalogue filters today: by exact,
 * case-sensitive name match against the facet definitions. Deliberately says
 * nothing about how the homepage then uses them (that is expected to change);
 * this is the raw mapping a per-dataset mapping would replace.
 */

export type FacetMatches = Record<string, ObsColumn[]>

/** Matching columns per filter key, in definition order; null when columns are unknown. */
export function matchFacets(d: AdminDataset, facets: FacetDefinition[]): FacetMatches | null {
  const columns = d.metadata?.obs_columns
  if (!columns) return null
  const byName = new Map(columns.map((c) => [c.name, c]))
  const out: FacetMatches = {}
  for (const f of facets) {
    out[f.key] = f.columns.map((name) => byName.get(name)).filter((c): c is ObsColumn => c != null)
  }
  return out
}

export interface Coverage {
  /** Datasets with at least one column feeding the filter. */
  covered: number
  /** Datasets whose columns are known (harvested at least once). */
  known: number
  /** Datasets with more than one column feeding the filter. */
  conflicts: number
}

export function facetCoverage(datasets: AdminDataset[], facets: FacetDefinition[]): Record<string, Coverage> {
  const out: Record<string, Coverage> = Object.fromEntries(
    facets.map((f) => [f.key, { covered: 0, known: 0, conflicts: 0 }]),
  )
  for (const d of datasets) {
    const m = matchFacets(d, facets)
    if (!m) continue
    for (const f of facets) {
      const c = out[f.key]
      c.known += 1
      if (m[f.key].length > 0) c.covered += 1
      if (m[f.key].length > 1) c.conflicts += 1
    }
  }
  return out
}

export interface ColumnSummary {
  name: string
  datasets: AdminDataset[]
  /** dtype, or "mixed" when datasets disagree. */
  kind: ObsColumn['dtype'] | 'mixed'
}

export interface NearMiss extends ColumnSummary {
  /** The filter column it almost matches. */
  target: string
  facetLabel: string
}

const normalise = (name: string) => name.toLowerCase().replace(/[\s_-]/g, '')

function unmappedSummaries(datasets: AdminDataset[], facets: FacetDefinition[]): ColumnSummary[] {
  const mapped = new Set(facets.flatMap((f) => f.columns))
  const byName = new Map<string, ColumnSummary>()
  for (const d of datasets) {
    for (const c of d.metadata?.obs_columns ?? []) {
      if (mapped.has(c.name)) continue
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

function nearTarget(name: string, facets: FacetDefinition[]): { target: string; facetLabel: string; facetKey: string } | null {
  const n = normalise(name)
  for (const f of facets) {
    const target = f.columns.find((c) => normalise(c) === n)
    if (target) return { target, facetLabel: f.label, facetKey: f.key }
  }
  return null
}

/** Unmapped columns that differ from a filter column only by case or separators. */
export function nearMisses(datasets: AdminDataset[], facets: FacetDefinition[]): NearMiss[] {
  const out: NearMiss[] = []
  for (const s of unmappedSummaries(datasets, facets)) {
    const hit = nearTarget(s.name, facets)
    if (hit) out.push({ ...s, target: hit.target, facetLabel: hit.facetLabel })
  }
  return out
}

/** Unmapped columns that are not near misses, most common first. */
export function unusedColumns(datasets: AdminDataset[], facets: FacetDefinition[]): ColumnSummary[] {
  return unmappedSummaries(datasets, facets).filter((s) => nearTarget(s.name, facets) == null)
}

/** One dataset's near-miss columns, by the filter they almost feed. */
export function datasetNearMisses(d: AdminDataset, facets: FacetDefinition[]): Record<string, ObsColumn[]> {
  const mapped = new Set(facets.flatMap((f) => f.columns))
  const out: Record<string, ObsColumn[]> = {}
  for (const c of d.metadata?.obs_columns ?? []) {
    if (mapped.has(c.name)) continue
    const hit = nearTarget(c.name, facets)
    if (hit) (out[hit.facetKey] ??= []).push(c)
  }
  return out
}

/** One dataset's columns that neither match nor nearly match a filter, by name. */
export function otherColumns(d: AdminDataset, facets: FacetDefinition[]): ObsColumn[] {
  const mapped = new Set(facets.flatMap((f) => f.columns))
  return (d.metadata?.obs_columns ?? [])
    .filter((c) => !mapped.has(c.name) && nearTarget(c.name, facets) == null)
    .sort((a, b) => a.name.localeCompare(b.name))
}
