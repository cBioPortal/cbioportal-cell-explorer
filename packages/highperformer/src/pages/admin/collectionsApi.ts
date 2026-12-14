import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import type { AdminCollection } from './types'
import { fail } from './usersApi'

type Schemas = components['schemas']

export async function createCollection(body: Schemas['CollectionCreate']): Promise<AdminCollection> {
  const { data, error, response } = await api.POST('/api/admin/collections', { body })
  if (!response?.ok || !data) fail(error, response)
  return data
}

export async function updateCollection(slug: string, body: Schemas['CollectionUpdate']): Promise<AdminCollection> {
  const { data, error, response } = await api.PUT('/api/admin/collections/{slug}', { params: { path: { slug } }, body })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** The API keeps the datasets (they become "No collection"); the UI only offers this for empty collections. */
export async function deleteCollection(slug: string): Promise<void> {
  const { error, response } = await api.DELETE('/api/admin/collections/{slug}', { params: { path: { slug } } })
  if (!response?.ok) fail(error, response)
}
