import { api } from '../../api'
import type { BindingUpdate, FieldBinding, UnboundColumn } from './types'

function fail(error: unknown, response: Response | undefined, verb: string): never {
  const ref = response?.headers?.get('x-request-id')
  const detail = (error as { detail?: unknown } | undefined)?.detail
  const message = typeof detail === 'string' ? detail : `${verb} failed (${response?.status ?? 'network'})`
  throw new Error(ref ? `${message} (ref ${ref})` : message)
}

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
