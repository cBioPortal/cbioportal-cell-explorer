import { api } from '../../api'
import { fail } from './apiError'
import type { BindingUpdate, FieldBinding, UnboundColumn } from './types'

/** Set what feeds one field in one dataset; resolves with the field's resolved binding. */
export async function setBinding(slug: string, field: string, body: BindingUpdate): Promise<FieldBinding> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}/fields/{key}', {
    params: { path: { slug, key: field } },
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
