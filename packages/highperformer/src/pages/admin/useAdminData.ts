import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../../api'
import type { AdminCollection, AdminDataset, AdminDatasource, AdminField, AdminFilter, FacetDefinition } from './types'

export interface AdminData {
  status: 'loading' | 'ready' | 'forbidden' | 'not_configured' | 'error'
  datasets: AdminDataset[]
  collections: AdminCollection[]
  datasources: AdminDatasource[]
  /** Every field (schema and custom), filters first. */
  fields: AdminField[]
  /** The enabled filter fields in filter order, for the mapping pages. */
  facets: FacetDefinition[]
  /** Every filter, including turned-off ones, in display order. */
  filters: AdminFilter[]
  error?: string
  replaceDataset: (d: AdminDataset) => void
  /** Refetch datasets, fields and filters. */
  reload: () => Promise<void>
  /** Slugs with a facet-column save in flight; their pickers are locked so saves never overlap. */
  saving: ReadonlySet<string>
  setSaving: (slug: string, on: boolean) => void
}

type AdminState = Omit<AdminData, 'replaceDataset' | 'reload' | 'saving' | 'setSaving'>

const EMPTY: AdminState = {
  status: 'loading',
  datasets: [],
  collections: [],
  datasources: [],
  fields: [],
  facets: [],
  filters: [],
}

/** Filter fields that are turned on, in filter order, shaped for the mapping pages. */
export function enabledFilterFields(fields: AdminField[]): FacetDefinition[] {
  return fields
    .filter((f) => f.filter?.enabled)
    .map((f) => ({ key: f.key, label: f.label, canonical: f.canonical, suggested: f.suggested, order: f.filter!.order }))
    .sort((a, b) => a.order - b.order)
}

/**
 * Fetches the admin lists once per mount. Pass `enabled=false` to make no
 * requests (signed-out and non-admin users must never hit admin endpoints).
 */
export function useAdminData(enabled = true): AdminData {
  const [state, setState] = useState<AdminState>(EMPTY)
  const [saving, setSavingSet] = useState<ReadonlySet<string>>(new Set())
  const setSaving = useCallback((slug: string, on: boolean) => {
    setSavingSet((prev) => {
      if (prev.has(slug) === on) return prev
      const next = new Set(prev)
      if (on) next.add(slug)
      else next.delete(slug)
      return next
    })
  }, [])
  const replaceDataset = useCallback((d: AdminDataset) => {
    setState((s) => ({ ...s, datasets: s.datasets.map((x) => (x.id === d.id ? d : x)) }))
  }, [])

  const load = useCallback(async (isCancelled: () => boolean, isReload = false) => {
    // A failed reload keeps the current data and rejects; only the initial load swaps in an error state.
    const fail = (status: AdminState['status'], message: string) => {
      if (isReload) throw new Error(message)
      setState({ ...EMPTY, status, error: status === 'error' ? message : undefined })
    }
    try {
      const [ds, cs, srcs, fs, fl] = await Promise.all([
        api.GET('/api/admin/datasets'),
        api.GET('/api/admin/collections'),
        api.GET('/api/admin/datasources'),
        api.GET('/api/admin/fields'),
        api.GET('/api/admin/filters'),
      ])
      if (isCancelled()) return
      const all = [ds, cs, srcs, fs, fl]
      const statuses = all.map((r) => r.response?.status)
      if (statuses.includes(403)) return fail('forbidden', 'Access denied (403)')
      if (statuses.includes(501)) return fail('not_configured', 'Admin is not configured (501)')
      const failed = all.find((r) => r.error || !r.data)
      if (failed) {
        return fail('error', `Request failed (${failed.response?.status ?? 'network'})`)
      }
      setState({
        status: 'ready',
        datasets: ds.data!.datasets,
        collections: cs.data!.collections,
        datasources: srcs.data!.datasources,
        fields: fs.data!.fields,
        facets: enabledFilterFields(fs.data!.fields),
        filters: fl.data!.filters,
      })
    } catch (e) {
      if (isReload) throw e instanceof Error ? e : new Error(String(e))
      if (!isCancelled()) setState({ ...EMPTY, status: 'error', error: e instanceof Error ? e.message : String(e) })
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void load(() => cancelled)
    return () => { cancelled = true }
  }, [enabled, load])

  const reload = useCallback(() => load(() => false, true), [load])

  return { ...state, replaceDataset, reload, saving, setSaving }
}

export const AdminDataContext = createContext<AdminData>({ ...EMPTY, replaceDataset: () => {}, reload: async () => {}, saving: new Set(), setSaving: () => {} })

export function useAdminContext(): AdminData {
  return useContext(AdminDataContext)
}
