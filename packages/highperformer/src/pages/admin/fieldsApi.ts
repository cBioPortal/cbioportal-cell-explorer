import { api } from '../../api'
import type { AdminField } from './types'

type NewField = { key: string; label: string; canonical: string; suggested: string[]; description?: string | null }
type FieldPatch = { label?: string; canonical?: string; suggested?: string[]; description?: string | null }

function fail(error: unknown, response: Response | undefined): never {
  const ref = response?.headers?.get('x-request-id')
  const detail = (error as { detail?: unknown } | undefined)?.detail
  const message = typeof detail === 'string' ? detail : `Save failed (${response?.status ?? 'network'})`
  throw new Error(ref ? `${message} (ref ${ref})` : message)
}

/** Every field, filters first. */
export async function listFields(): Promise<AdminField[]> {
  const { data, error, response } = await api.GET('/api/admin/fields')
  if (!response?.ok || !data) fail(error, response)
  return data.fields
}

/** Create a custom field; resolves with it. A duplicate key is a 409, a bad value a 422. */
export async function createField(body: NewField): Promise<AdminField> {
  const { data, error, response } = await api.POST('/api/admin/fields', { body })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Update a field. Send only the values being changed: an explicit null is a 422. */
export async function updateField(key: string, body: FieldPatch): Promise<AdminField> {
  const { data, error, response } = await api.PUT('/api/admin/fields/{key}', {
    params: { path: { key } },
    body,
  })
  if (!response?.ok || !data) fail(error, response)
  return data
}
