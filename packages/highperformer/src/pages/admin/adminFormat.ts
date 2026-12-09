import type { AdminCollection, AdminDataset, FacetDefinition } from './types'

type Metadata = AdminDataset['metadata']

export type StrataState = 'unknown' | 'none' | 'yes'

export function strataState(md: Metadata): StrataState {
  if (md == null || md.strata == null) return 'unknown'
  const { atomic, coarse } = md.strata
  if (atomic == null && coarse.length === 0) return 'none'
  return 'yes'
}

export function facetLabelFor(
  column: string,
  facets: FacetDefinition[],
): string | null {
  const facet = facets.find((f) => f.columns.includes(column))
  return facet ? facet.label : null
}

export type HarvestState =
  | { kind: 'unknown' }
  | { kind: 'ok'; at: string }
  | { kind: 'error'; at: string; error: string }

export function harvestState(md: Metadata): HarvestState {
  if (md == null) return { kind: 'unknown' }
  if (md.status === 'ok') return { kind: 'ok', at: md.last_attempt_at }
  if (md.status === 'error') {
    return { kind: 'error', at: md.last_attempt_at, error: md.error ?? '' }
  }
  return { kind: 'unknown' }
}

export function collectionName(
  id: string | null,
  collections: AdminCollection[],
): string | null {
  if (id == null) return null
  const match = collections.find((c) => c.id === id)
  return match ? match.name : null
}
