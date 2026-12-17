import { api } from '../../api'
import { fail } from './apiError'
import type { BindingUpdate, FieldBinding, UnboundColumn } from './types'

/** Set what feeds one field in one dataset (in one store when given); resolves with the field's resolved binding. */
export async function setBinding(
  slug: string,
  field: string,
  body: BindingUpdate,
  store?: string,
): Promise<FieldBinding> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}/fields/{key}', {
    params: { path: { slug, key: field }, ...(store ? { query: { store } } : {}) },
    body,
  })
  if (!response?.ok || !data) fail(error, response, 'Save')
  return data
}

/** Columns no field uses on a dataset, most common first. */
export async function listUnboundColumns(): Promise<UnboundColumn[]> {
  const { data, error, response } = await api.GET('/api/admin/fields/unbound-columns')
  if (!response?.ok || !data) fail(error, response, 'Request')
  return data.columns
}

/** Set or clear (null) the optional IDs column of one field (in one store when given). */
export async function setIdColumn(
  slug: string,
  field: string,
  column: string | null,
  store?: string,
): Promise<FieldBinding> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}/fields/{key}/id-column', {
    params: { path: { slug, key: field }, ...(store ? { query: { store } } : {}) },
    body: { column },
  })
  if (!response?.ok || !data) fail(error, response, 'Save')
  return data
}
