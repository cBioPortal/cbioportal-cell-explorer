import { api } from '../../api'
import type { AdminStore } from './storesApi'

export type DescriptorName = 'x_value_type' | 'gene_symbol_column' | 'gene_id_type' | 'gene_reference'

const path = (slug: string, store_id: string, name: string) => ({ params: { path: { slug, store_id, name } } })

/** Throws the backend's `detail` (e.g. a 422 naming the bad column). */
function failure({ error, response }: { error?: unknown; response?: { status: number } }): Error {
  const detail = (error as { detail?: unknown } | undefined)?.detail
  return new Error(typeof detail === 'string' ? detail : `Request failed (${response?.status ?? 'network'})`)
}

/** `null` is valid only for `gene_symbol_column` (the var index). */
export async function setDescriptor(slug: string, storeId: string, name: DescriptorName, value: unknown): Promise<AdminStore> {
  const r = await api.PUT('/api/admin/datasets/{slug}/stores/{store_id}/descriptors/{name}', {
    ...path(slug, storeId, name),
    body: { value },
  })
  if (r.response?.ok && r.data) return r.data
  throw failure(r)
}

export async function clearDescriptor(slug: string, storeId: string, name: DescriptorName): Promise<AdminStore> {
  const r = await api.DELETE('/api/admin/datasets/{slug}/stores/{store_id}/descriptors/{name}', path(slug, storeId, name))
  if (r.response?.ok && r.data) return r.data
  throw failure(r)
}
