import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import type { AdminDataset } from './types'
import { fail } from './usersApi'

export type DatasetPatch = components['schemas']['DatasetUpdate']

/** Update some of a dataset's settings; resolves with the updated dataset or throws the server's message. */
export async function updateDataset(slug: string, patch: DatasetPatch): Promise<AdminDataset> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}', {
    params: { path: { slug } },
    body: patch,
  })
  if (!response?.ok || !data) {
    const ref = response?.headers?.get('x-request-id')
    const detail = (error as { detail?: unknown } | undefined)?.detail
    const message = typeof detail === 'string' ? detail : `Save failed (${response?.status ?? 'network'})`
    throw new Error(ref ? `${message} (ref ${ref})` : message)
  }
  return data
}

/** Re-read a dataset's metadata from its store; resolves with the updated dataset or throws the server's message. */
export async function refreshMetadata(slug: string): Promise<AdminDataset> {
  const { data, error, response } = await api.POST('/api/admin/datasets/{slug}/metadata/refresh', {
    params: { path: { slug } },
  })
  if (!response?.ok || !data) {
    const ref = response?.headers?.get('x-request-id')
    const detail = (error as { detail?: unknown } | undefined)?.detail
    const message = typeof detail === 'string' ? detail : `Refresh failed (${response?.status ?? 'network'})`
    throw new Error(ref ? `${message} (ref ${ref})` : message)
  }
  return data
}

type DatasetCreate = components['schemas']['DatasetCreate']
/** What the Add dataset form sends; the server defaults the rest (private, chat off, no roles). */
export type NewDataset = Pick<DatasetCreate, 'datasource_id' | 'name' | 'slug' | 'path' | 'collection_id' | 'description'>

/** Register a dataset (its first store is the given path); resolves with it, harvested where the store could be read. */
export async function createDataset(body: NewDataset): Promise<AdminDataset> {
  // The generated type marks server-defaulted fields as required.
  const { data, error, response } = await api.POST('/api/admin/datasets', { body: body as DatasetCreate })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Remove a dataset from the catalogue (its store records go with it; files are never touched). */
export async function deleteDataset(slug: string): Promise<void> {
  const { error, response } = await api.DELETE('/api/admin/datasets/{slug}', { params: { path: { slug } } })
  if (!response?.ok) fail(error, response)
}
