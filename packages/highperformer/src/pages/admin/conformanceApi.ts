import { useEffect, useState } from 'react'
import type { components } from '@cbioportal-cell-explorer/api-client'
import { api } from '../../api'
import { getCoverage } from './ontologyApi'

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

type CoverageRow = Awaited<ReturnType<typeof getCoverage>>[number]

const CORE_FIELDS = new Set(['cell_type', 'tissue', 'disease', 'assay', 'organism'])
const values = (n: number) => (n === 1 ? '1 value' : `${n} values`)

/**
 * The linked core fields with values left to confirm, worded as the server words them, from the
 * row's field counts. Deprecated terms aren't counted here, so those fields count as done.
 */
function unconfirmedCore(r: CoverageRow): Conformance['missing']['harmonised'] {
  return r.fields
    .filter((f) => f.bound && CORE_FIELDS.has(f.field))
    .flatMap((f) => {
      if (f.total == null) return [{ text: `${f.label}: refresh metadata to record values`, tab: 'ontology' as const, field: f.field }]
      const left = f.suggested + f.unmapped
      return left > 0 ? [{ text: `${f.label}: ${values(left)} not confirmed`, tab: 'ontology' as const, field: f.field }] : []
    })
}

const NEXT: Partial<Record<Conformance['level'], string>> = { not_explorable: 'explorable', explorable: 'described', described: 'harmonised' }

/** Every dataset's conformance by slug; undefined while loading, 'error' when the request failed. */
export type CoverageConformance = Map<string, Conformance> | 'error' | undefined

/**
 * Each dataset's level for the datasets list, from the ontology coverage report, fetched once. Coverage
 * lists only what blocks the next level up, so that is what `missing` holds; while core fields are still
 * being linked, the unconfirmed linked core fields are added from the field counts.
 */
export function useCoverage(): CoverageConformance {
  const [coverage, setCoverage] = useState<CoverageConformance>(undefined)
  useEffect(() => {
    let stale = false
    getCoverage().then(
      (rows) => {
        if (stale) return
        const byslug = new Map<string, Conformance>()
        for (const r of rows) {
          const level = r.level as Conformance['level']
          const next = NEXT[level]
          const missing: Conformance['missing'] = next ? { [next]: r.missing } : {}
          if (level === 'explorable') missing.harmonised = unconfirmedCore(r)
          byslug.set(r.slug, { schema_version: '', level, missing })
        }
        setCoverage(byslug)
      },
      () => {
        if (!stale) setCoverage('error')
      },
    )
    return () => {
      stale = true
    }
  }, [])
  return coverage
}
