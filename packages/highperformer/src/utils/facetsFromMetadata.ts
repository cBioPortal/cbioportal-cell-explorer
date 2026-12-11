import type { FacetDef } from './facets'

/**
 * Turns a dataset's harvested obs columns into facet values.
 *
 * The backend marks columns with a canonical `facet` key, so `author_cell_type`
 * and `cell_type` both arrive as `cell_type`. Everything below is the judgement
 * the frontend applies on top of that designation — what makes a *usable*
 * filter, as opposed to what is technically categorical.
 */

export interface ObsColumn {
  name: string
  dtype: 'categorical' | 'numeric' | 'string'
  cardinality?: number | null
  values?: string[] | null
  facet?: string | null
}

/** Ordering for facets we know; anything else sorts after, alphabetically. */
const PREFERRED_ORDER = ['tissue', 'cell_type', 'disease', 'assay']

/**
 * `cell_type` arrives from both `cell_type` (87 ontology labels — "B cell",
 * "CD14-positive monocyte") and `author_cell_type` (71 author shorthand —
 * "AE1", "AT1"). Unioned they make 157 values of mixed vocabulary, and
 * `disease` similarly picks up `condition`'s "TST" and "fresh", which are not
 * diseases.
 *
 * So where several columns claim one facet, the column named exactly like the
 * facet takes it — that is the standardised one. Only if none matches do the
 * others contribute, so a dataset carrying just `author_cell_type` still gets
 * cell types.
 */
export function facetValuesFor(columns: ObsColumn[]): Record<string, string[]> {
  const byFacet = new Map<string, ObsColumn[]>()
  for (const column of columns) {
    if (!column.facet || column.dtype !== 'categorical') continue
    if (!column.values || column.values.length === 0) continue
    const list = byFacet.get(column.facet)
    if (list) list.push(column)
    else byFacet.set(column.facet, [column])
  }

  const facets: Record<string, string[]> = {}
  for (const [key, candidates] of byFacet) {
    const canonical = candidates.find((c) => c.name === key)
    const chosen = canonical ? [canonical] : candidates

    const values = new Set<string>()
    for (const column of chosen) {
      for (const value of column.values ?? []) values.add(value)
    }
    if (values.size > 0) facets[key] = [...values]
  }
  return facets
}

/** "cell_type" → "Cell type". No manifest endpoint exists to supply labels. */
export function labelForFacet(key: string): string {
  const words = key.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * The filters offered across the whole catalogue: every facet the backend
 * marks, however many values it has. The backend marks only the four main
 * filters (Tissue, Cell type, Disease, Assay), so there is no ceiling to hide
 * identifier-like facets any more; a long list is browsed with the sidebar's
 * search and "Show all".
 */
export function facetDefsFrom(
  perDataset: Record<string, string[]>[],
  filters?: { key: string; label: string; order: number }[] | null,
): FacetDef[] {
  const keys = new Set<string>()
  for (const facets of perDataset) {
    for (const [key, values] of Object.entries(facets)) if (values.length > 0) keys.add(key)
  }

  // The deployment's configured list (enabled, ordered) wins when we have it.
  if (filters) {
    return filters
      .filter((f) => keys.has(f.key))
      .map((f) => ({ key: f.key, label: f.label, order: f.order }))
      .sort((a, b) => a.order - b.order)
  }

  return [...keys]
    .map((key) => {
      const index = PREFERRED_ORDER.indexOf(key)
      return { key, label: labelForFacet(key), order: index === -1 ? 1000 : index * 10 }
    })
    // Unknown facets share one order and are separated alphabetically here,
    // rather than by first character, which collided.
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
}
