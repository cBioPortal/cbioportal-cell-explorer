import { suggestionsFor } from './filterMapping'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

/**
 * Column summaries across datasets. A column is "effective" when the server
 * tagged it as feeding a filter (`facet` set); a "near miss" is an untagged
 * column suggested for a filter (a hint only: it feeds nothing until set);
 * "other/unused" is neither.
 */

export interface ColumnSummary {
  name: string
  datasets: AdminDataset[]
  /** dtype, or "mixed" when datasets disagree. */
  kind: ObsColumn['dtype'] | 'mixed'
}

export interface NearMiss extends ColumnSummary {
  /** The filter it is suggested for. */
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
    out.push({ ...s, facetLabel: hit.facet.label })
  }
  return out.sort((a, b) => a.facetLabel.localeCompare(b.facetLabel) || a.name.localeCompare(b.name))
}

/**
 * Columns neither tagged nor suggested in any dataset, most common first. A
 * name tagged or suggested anywhere is left out everywhere, so it is not listed
 * as unused just because one dataset's copy can't feed a filter.
 */
export function unusedColumns(datasets: AdminDataset[], facets: FacetDefinition[]): ColumnSummary[] {
  const used = new Set<string>()
  for (const d of datasets) {
    for (const c of d.metadata?.obs_columns ?? []) if (c.facet != null) used.add(c.name)
    for (const name of suggestedIn(d, facets).keys()) used.add(name)
  }
  return summaries(datasets, (_, c) => !used.has(c.name))
}

/** One dataset's columns that are neither tagged nor suggested. */
export function otherColumns(d: AdminDataset, facets: FacetDefinition[]): ObsColumn[] {
  const suggested = suggestedIn(d, facets)
  return (d.metadata?.obs_columns ?? [])
    .filter((c) => c.facet == null && !suggested.has(c.name))
    .sort((a, b) => a.name.localeCompare(b.name))
}
