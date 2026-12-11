import { updateDataset } from './saveDataset'
import type { AdminDataset } from './types'

/** Save a dataset's filter-to-column mapping; resolves with the updated dataset. */
export function saveFacetColumns(
  slug: string,
  next: Record<string, string | null>,
): Promise<AdminDataset> {
  return updateDataset(slug, { facet_columns: next })
}
