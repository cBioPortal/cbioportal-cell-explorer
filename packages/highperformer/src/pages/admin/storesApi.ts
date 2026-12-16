import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import type { AdminDataset } from './types'

type Schemas = components['schemas']

export type AdminStore = Schemas['StoreResponse']
export type NewStore = Schemas['StoreCreate']
export interface Preflight {
  explorable_problems: string[]
  warnings: string[]
  /** Value-map drift per field; null counts mean the store's values are not recorded. */
  drift?: Schemas['FieldDrift'][]
}

export type StoreResult<T> = { data: T } | { error: string; problems?: string[] }

type Failure = { error?: unknown; response?: { status: number } }

function fail({ error, response }: Failure): { error: string; problems?: string[] } {
  const detail = (error as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') return { error: detail }
  if (detail && typeof detail === 'object') {
    const { message, problems } = detail as { message?: unknown; problems?: unknown }
    if (typeof message === 'string') {
      return Array.isArray(problems) ? { error: message, problems: problems.map(String) } : { error: message }
    }
  }
  return { error: `Request failed (${response?.status ?? 'network'})` }
}

const slugPath = (slug: string) => ({ params: { path: { slug } } })
const storePath = (slug: string, store_id: string) => ({ params: { path: { slug, store_id } } })

export async function listStores(slug: string): Promise<StoreResult<AdminStore[]>> {
  const r = await api.GET('/api/admin/datasets/{slug}/stores', slugPath(slug))
  return r.response?.ok && r.data ? { data: r.data.stores } : fail(r)
}

export async function addStore(slug: string, body: NewStore): Promise<StoreResult<AdminStore>> {
  const r = await api.POST('/api/admin/datasets/{slug}/stores', { ...slugPath(slug), body })
  return r.response?.ok && r.data ? { data: r.data } : fail(r)
}

export async function refreshStore(slug: string, id: string): Promise<StoreResult<AdminStore>> {
  const r = await api.POST('/api/admin/datasets/{slug}/stores/{store_id}/refresh', storePath(slug, id))
  return r.response?.ok && r.data ? { data: r.data } : fail(r)
}

export async function preflightStore(slug: string, id: string): Promise<StoreResult<Preflight>> {
  const r = await api.GET('/api/admin/datasets/{slug}/stores/{store_id}/preflight', storePath(slug, id))
  return r.response?.ok && r.data ? { data: r.data } : fail(r)
}

/** A 409 (store not explorable) comes back as `{ error, problems }`. */
export async function activateStore(slug: string, id: string): Promise<StoreResult<AdminDataset>> {
  const r = await api.POST('/api/admin/datasets/{slug}/stores/{store_id}/activate', storePath(slug, id))
  return r.response?.ok && r.data ? { data: r.data } : fail(r)
}

export async function deleteStore(slug: string, id: string): Promise<StoreResult<null>> {
  const r = await api.DELETE('/api/admin/datasets/{slug}/stores/{store_id}', storePath(slug, id))
  return r.response?.ok ? { data: null } : fail(r)
}

/** Set (or clear with null) a store's own default view. */
export async function saveStoreView(
  slug: string,
  id: string,
  view: Record<string, unknown> | null,
): Promise<StoreResult<AdminStore>> {
  const r = await api.PUT('/api/admin/datasets/{slug}/stores/{store_id}', { ...storePath(slug, id), body: { default_view: view } })
  return r.response?.ok && r.data ? { data: r.data } : fail(r)
}
