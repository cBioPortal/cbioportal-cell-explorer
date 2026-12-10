import { suggestionsFor } from './filterMapping'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

/**
 * Column summaries across datasets. A column is "effective" when the server
 * tagged it as feeding a filter (`facet` set); a "near miss" is an untagged
 * column suggested for a filter; "other/unused" is neither.
 */

export type FacetMatches = Record<string, ObsColumn[]>

/**
 * Thin compatibility export for MappingGrid/TagsTab (rewritten in a later
 * task): the column tagged for each filter, as a zero-or-one-element list.
 */
export function matchFacets(d: AdminDataset, facets: FacetDefinition[]): FacetMatches | null {
  const columns = d.metadata?.obs_columns
  if (!columns) return null
  const out: FacetMatches = {}
  for (const f of facets) out[f.key] = columns.filter((c) => c.facet === f.key)
  return out
}

export interface Coverage {
  /** Datasets with a column feeding the filter. */
  covered: number
  /** Datasets whose columns are known (harvested at least once). */
  known: number
  /** Always 0: the server tags at most one column per filter. */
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
      out[f.key].known += 1
      if (m[f.key].length > 0) out[f.key].covered += 1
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
  /** The filter's canonical column it could stand in for. */
  target: string
  facetLabel: string
}

/** Untagged columns suggested for some filter in this dataset, by column name. */
function suggestedIn(d: AdminDataset, facets: FacetDefinition[]): Map<string, { facet: FacetDefinition; column: ObsColumn }> {
  const out = new Map<string, { facet: FacetDefinition; column: ObsColumn }>()
  for (const f of facets) {
    for (const column of suggestionsFor(d, f)) {
      if (column.facet == null && !out.has(column.name)) out.set(column.name, { facet: f, column })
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

/** Untagged columns suggested for a filter, aggregated across datasets. */
export function nearMisses(datasets: AdminDataset[], facets: FacetDefinition[]): NearMiss[] {
  const suggested = new Map(datasets.map((d) => [d, suggestedIn(d, facets)]))
  const out: NearMiss[] = []
  for (const s of summaries(datasets, (d, c) => suggested.get(d)!.has(c.name))) {
    const hit = suggested.get(s.datasets[0])!.get(s.name)!
    out.push({ ...s, target: hit.facet.canonical, facetLabel: hit.facet.label })
  }
  return out.sort((a, b) => a.facetLabel.localeCompare(b.facetLabel) || a.name.localeCompare(b.name))
}

/** Columns neither tagged nor suggested, most common first. */
export function unusedColumns(datasets: AdminDataset[], facets: FacetDefinition[]): ColumnSummary[] {
  const suggested = new Map(datasets.map((d) => [d, suggestedIn(d, facets)]))
  return summaries(datasets, (d, c) => c.facet == null && !suggested.get(d)!.has(c.name))
}

/** One dataset's suggested (untagged) columns, by the filter they could feed. */
export function datasetNearMisses(d: AdminDataset, facets: FacetDefinition[]): Record<string, ObsColumn[]> {
  const out: Record<string, ObsColumn[]> = {}
  for (const f of facets) {
    const list = suggestionsFor(d, f).filter((c) => c.facet == null)
    if (list.length) out[f.key] = list
  }
  return out
}

/** One dataset's columns that are neither tagged nor suggested. */
export function otherColumns(d: AdminDataset, facets: FacetDefinition[]): ObsColumn[] {
  const suggested = suggestedIn(d, facets)
  return (d.metadata?.obs_columns ?? [])
    .filter((c) => c.facet == null && !suggested.has(c.name))
    .sort((a, b) => a.name.localeCompare(b.name))
}
