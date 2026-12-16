import { api } from '../../api'
import { fail } from './apiError'
import type { BatchResult, MapBatch, MapHistoryRow, TermHit, ValueChange, ValueMap } from './types'

const storeQuery = (store?: string) => (store ? { query: { store } } : {})

/** Every mapped field of a dataset, with each raw value and its entry. */
export async function getValueMap(slug: string, store?: string): Promise<ValueMap> {
  const { data, error, response } = await api.GET('/api/admin/datasets/{slug}/value-map', {
    params: { path: { slug }, ...storeQuery(store) },
  })
  if (!response?.ok || !data) fail(error, response, 'Request')
  return data
}

/** Set or clear the target of raw values in one field. */
export async function setValues(slug: string, field: string, changes: ValueChange[]): Promise<BatchResult> {
  const { data, error, response } = await api.PUT('/api/admin/datasets/{slug}/value-map/{field}', {
    params: { path: { slug, field } },
    body: { changes },
  })
  if (!response?.ok || !data) fail(error, response, 'Save')
  return data
}

/** Confirm suggested values in a field; null confirms every suggestion. */
export async function confirmSuggestions(slug: string, field: string, values: string[] | null, store?: string): Promise<BatchResult> {
  const { data, error, response } = await api.POST('/api/admin/datasets/{slug}/value-map/{field}/confirm', {
    params: { path: { slug, field }, ...storeQuery(store) },
    body: { values },
  })
  if (!response?.ok || !data) fail(error, response, 'Confirm')
  return data
}

/** Suggest targets for unmapped values; null runs every field. */
export async function runSuggestions(slug: string, field: string | null, store?: string): Promise<BatchResult> {
  const { data, error, response } = await api.POST('/api/admin/datasets/{slug}/value-map/suggest', {
    params: { path: { slug }, ...storeQuery(store) },
    body: { field },
  })
  if (!response?.ok || !data) fail(error, response, 'Suggest')
  return data
}

/** Change batches, newest first; pass the last batch's time as `before` for the next page. */
export async function listMapHistory(slug: string, before?: string): Promise<MapBatch[]> {
  const { data, error, response } = await api.GET('/api/admin/datasets/{slug}/value-map/history', {
    params: { path: { slug }, query: { before } },
  })
  if (!response?.ok || !data) fail(error, response, 'Request')
  return data.batches
}

/** Every change to one raw value, newest first. */
export async function valueHistory(slug: string, field: string, value: string): Promise<MapHistoryRow[]> {
  const { data, error, response } = await api.GET('/api/admin/datasets/{slug}/value-map/{field}/history', {
    params: { path: { slug, field }, query: { value } },
  })
  if (!response?.ok || !data) fail(error, response, 'Request')
  return data.rows
}

/** Reverse one batch of changes. */
export async function undoBatch(slug: string, batchId: string): Promise<BatchResult> {
  const { data, error, response } = await api.POST('/api/admin/datasets/{slug}/value-map/undo', {
    params: { path: { slug } },
    body: { batch_id: batchId },
  })
  if (!response?.ok || !data) fail(error, response, 'Undo')
  return data
}

/** Put the map back as it was at a time; null restores every field. */
export async function restoreMap(slug: string, at: string, field: string | null): Promise<BatchResult> {
  const { data, error, response } = await api.POST('/api/admin/datasets/{slug}/value-map/restore', {
    params: { path: { slug } },
    body: { at, field },
  })
  if (!response?.ok || !data) fail(error, response, 'Restore')
  return data
}

/** Terms a field's values may map to, matching a query of at least 2 characters. */
export async function searchTerms(field: string, q: string, limit?: number): Promise<TermHit[]> {
  const { data, error, response } = await api.GET('/api/admin/terms', {
    params: { query: { field, q, limit } },
  })
  if (!response?.ok || !data) fail(error, response, 'Search')
  return data.results
}
