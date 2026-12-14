import { collectionName, harvestState, strataState } from './adminFormat'
import { needsAttention } from './filterMapping'
import type { AdminCollection, AdminDataset, AdminField } from './types'

export type Problem = 'harvest-error' | 'missing-filters' | 'not-harvested' | 'strata-unknown' | 'no-strata' | 'private'

export const PROBLEMS: Problem[] = ['harvest-error', 'missing-filters', 'not-harvested', 'strata-unknown', 'no-strata', 'private']

export interface DatasetGroup {
  /** Collection id, or null for datasets in no collection. */
  id: string | null
  /** Collection name, or null for datasets in no collection. */
  name: string | null
  datasets: AdminDataset[]
  /** Sum of known cell counts; null when no dataset in the group has one. */
  cells: number | null
}

const SEPARATORS = [' — ', ' – ', ' - ', ': ']

/**
 * Dataset names often repeat their collection ("HTAN X — All Cells"). Under a
 * collection heading, show only the part after the separator.
 */
export function displayName(name: string, collection: string | null): string {
  if (!collection) return name
  for (const sep of SEPARATORS) {
    const prefix = collection + sep
    if (name.toLowerCase().startsWith(prefix.toLowerCase()) && name.length > prefix.length) {
      return name.slice(prefix.length)
    }
  }
  return name
}

/** `filters`: the turned-on filter fields, for 'missing-filters'. */
export function hasProblem(d: AdminDataset, problem: Problem, filters: AdminField[]): boolean {
  const harvest = harvestState(d.metadata).kind
  switch (problem) {
    case 'harvest-error':
      return harvest === 'error'
    case 'missing-filters':
      return needsAttention(d, filters)
    case 'not-harvested':
      return harvest === 'unknown'
    // A failed harvest also leaves strata unknown; count it under the harvest.
    case 'strata-unknown':
      return harvest === 'ok' && strataState(d.metadata) === 'unknown'
    case 'no-strata':
      return strataState(d.metadata) === 'none'
    case 'private':
      return !d.is_public
  }
}

export function problemCounts(datasets: AdminDataset[], filters: AdminField[]): Record<Problem, number> {
  const counts = Object.fromEntries(PROBLEMS.map((p) => [p, 0])) as Record<Problem, number>
  for (const d of datasets) for (const p of PROBLEMS) if (hasProblem(d, p, filters)) counts[p] += 1
  return counts
}

export function summarise(datasets: AdminDataset[]) {
  const collectionIds = new Set(datasets.map((d) => d.collection_id).filter((id) => id != null))
  return {
    datasets: datasets.length,
    cells: datasets.reduce((sum, d) => sum + (d.metadata?.n_obs ?? 0), 0),
    collections: collectionIds.size,
  }
}

export function groupDatasets(
  datasets: AdminDataset[],
  collections: AdminCollection[],
  { query, problem }: { query: string; problem: Problem | null },
  filters: AdminField[],
): DatasetGroup[] {
  const q = query.trim().toLowerCase()
  const groups = new Map<string | null, DatasetGroup>()

  for (const d of datasets) {
    const coll = collectionName(d.collection_id, collections)
    if (problem && !hasProblem(d, problem, filters)) continue
    if (q && ![d.name, d.slug, coll ?? ''].some((s) => s.toLowerCase().includes(q))) continue
    const id = coll == null ? null : d.collection_id
    let group = groups.get(id)
    if (!group) {
      group = { id, name: coll, datasets: [], cells: null }
      groups.set(id, group)
    }
    group.datasets.push(d)
    const n = d.metadata?.n_obs
    if (n != null) group.cells = (group.cells ?? 0) + n
  }

  const list = [...groups.values()]
  for (const g of list) g.datasets.sort((a, b) => a.name.localeCompare(b.name))
  return list.sort((a, b) => {
    if (a.name == null) return 1
    if (b.name == null) return -1
    return a.name.localeCompare(b.name)
  })
}

/** A DatasetGroup shaped for CollectionGroupedTable: each dataset becomes an item `{ dataset }`. */
export type DatasetItemGroup = DatasetGroup & { items: { dataset: AdminDataset }[] }

export function asItemGroups(groups: DatasetGroup[]): DatasetItemGroup[] {
  return groups.map((g) => ({ ...g, items: g.datasets.map((dataset) => ({ dataset })) }))
}
