import { api } from '../../api'
import type { AdminFilter } from './types'

type NewFilter = { key: string; label: string; canonical: string; suggested: string[] }
type FilterPatch = { label?: string; canonical?: string; suggested?: string[]; enabled?: boolean }

function fail(error: unknown, response: Response | undefined): never {
  const ref = response?.headers?.get('x-request-id')
  const detail = (error as { detail?: unknown } | undefined)?.detail
  const message = typeof detail === 'string' ? detail : `Save failed (${response?.status ?? 'network'})`
  throw new Error(ref ? `${message} (ref ${ref})` : message)
}

/** Create a filter; resolves with the new filter. */
export async function addFilter(body: NewFilter): Promise<AdminFilter> {
  const { data, error, response } = await api.POST('/api/admin/filters', { body })
  if (!response?.ok || !data) fail(error, response)
  return data
}

/** Update a filter. Send only the fields being changed: an explicit null is a 422. */
export async function updateFilter(key: string, body: FilterPatch): Promise<AdminFilter> {
  const { data, error, response } = await api.PUT('/api/admin/filters/{key}', {
    params: { path: { key } },
    body,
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
