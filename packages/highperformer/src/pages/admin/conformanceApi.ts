import { useEffect, useState } from 'react'
import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'

export type Conformance = components['schemas']['Conformance']

/** How well a dataset, as one store describes it, meets the schema. */
export async function getConformance(slug: string, store: string): Promise<Conformance | null> {
  try {
    const { data, response } = await api.GET('/api/admin/datasets/{slug}/conformance', {
      params: { path: { slug }, query: { store } },
    })
    return response?.ok && data ? data : null
  } catch {
    return null
  }
}

/** Conformance of one store; refetched when the store or `version` changes, and only the newest answer is kept. */
export function useConformance(slug: string | undefined, storeId: string | undefined, version = 0): Conformance | undefined {
  const [state, setState] = useState<{ key: string; value: Conformance } | null>(null)
  const key = slug && storeId ? `${slug}/${storeId}` : null
  useEffect(() => {
    if (!slug || !storeId) return
    let stale = false
    void getConformance(slug, storeId).then((value) => {
      if (!stale && value) setState({ key: `${slug}/${storeId}`, value })
    })
    return () => {
      stale = true
    }
  }, [slug, storeId, version])
  return state && state.key === key ? state.value : undefined
}
