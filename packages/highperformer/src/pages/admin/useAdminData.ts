import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../../api'
import type { AdminCollection, AdminDataset, AdminDatasource, FacetDefinition } from './types'

export interface AdminData {
  status: 'loading' | 'ready' | 'forbidden' | 'not_configured' | 'error'
  datasets: AdminDataset[]
  collections: AdminCollection[]
  datasources: AdminDatasource[]
  facets: FacetDefinition[]
  error?: string
}

const EMPTY: AdminData = {
  status: 'loading',
  datasets: [],
  collections: [],
  datasources: [],
  facets: [],
}

/**
 * Fetches the admin lists once per mount. Pass `enabled=false` to make no
 * requests (signed-out and non-admin users must never hit admin endpoints).
 */
export function useAdminData(enabled = true): AdminData {
  const [state, setState] = useState<AdminData>(EMPTY)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    ;(async () => {
      try {
        const [ds, cs, srcs, fs] = await Promise.all([
          api.GET('/api/admin/datasets'),
          api.GET('/api/admin/collections'),
          api.GET('/api/admin/datasources'),
          api.GET('/api/admin/facets/definitions'),
        ])
        if (cancelled) return
        const all = [ds, cs, srcs, fs]
        const statuses = all.map((r) => r.response?.status)
        if (statuses.includes(403)) return setState({ ...EMPTY, status: 'forbidden' })
        if (statuses.includes(501)) return setState({ ...EMPTY, status: 'not_configured' })
        const failed = all.find((r) => r.error || !r.data)
        if (failed) {
          return setState({ ...EMPTY, status: 'error', error: `Request failed (${failed.response?.status ?? 'network'})` })
        }
        setState({
          status: 'ready',
          datasets: ds.data!.datasets,
          collections: cs.data!.collections,
          datasources: srcs.data!.datasources,
          facets: fs.data!.facets,
        })
      } catch (e) {
        if (!cancelled) setState({ ...EMPTY, status: 'error', error: e instanceof Error ? e.message : String(e) })
      }
    })()
    return () => { cancelled = true }
  }, [enabled])

  return state
}

export const AdminDataContext = createContext<AdminData>(EMPTY)

export function useAdminContext(): AdminData {
  return useContext(AdminDataContext)
}
