import { api } from '../../api'
import type { AdminDataset } from './types'

/** Save a dataset's filter-to-column mapping; resolves with the updated dataset. */
export async function saveFacetColumns(
  slug: string,
  next: Record<string, string | null>,
): Promise<AdminDataset> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}', {
    params: { path: { slug } },
    body: { facet_columns: next },
  })
  if (!response?.ok || !data) {
    const detail = (error as { detail?: unknown } | undefined)?.detail
    throw new Error(typeof detail === 'string' ? detail : `Save failed (${response?.status ?? 'network'})`)
  }
  return data
}
