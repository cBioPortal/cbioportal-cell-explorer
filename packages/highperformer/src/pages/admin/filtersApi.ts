import { api } from '../../api'
import type { AdminFilter } from './types'

function fail(error: unknown, response: Response | undefined): never {
  const ref = response?.headers?.get('x-request-id')
  const detail = (error as { detail?: unknown } | undefined)?.detail
  const message = typeof detail === 'string' ? detail : `Save failed (${response?.status ?? 'network'})`
  throw new Error(ref ? `${message} (ref ${ref})` : message)
}

/** Show a field in the homepage filter bar (404 unknown field, 409 already a filter). */
export async function addFilter(field: string): Promise<AdminFilter> {
  const { data, error, response } = await api.POST('/api/admin/filters', { body: { field } })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Turn a filter on or off; the last one on cannot be turned off (422). */
export async function setFilterEnabled(key: string, enabled: boolean): Promise<AdminFilter> {
  const { data, error, response } = await api.PUT('/api/admin/filters/{key}', {
    params: { path: { key } },
    body: { enabled },
  })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Set the filter order; resolves with the reordered filters. */
export async function reorderFilters(keys: string[]): Promise<AdminFilter[]> {
  const { data, error, response } = await api.PUT('/api/admin/filters/order', { body: { keys } })
  if (!response?.ok || !data) fail(error, response)
  return data.filters
}
