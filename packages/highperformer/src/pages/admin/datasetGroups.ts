import { collectionName, harvestState, strataState } from './adminFormat'
import { needsAttention } from './filterMapping'
import type { AdminCollection, AdminDataset, AdminField } from './types'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

export type Problem = 'harvest-error' | 'missing-filters' | 'not-harvested' | 'strata-unknown' | 'no-strata' | 'private'

export const PROBLEMS: Problem[] = ['harvest-error', 'missing-filters', 'not-harvested', 'strata-unknown', 'no-strata', 'private']

/** What each problem means and where it is fixed, shown on the problem buttons. */
export const PROBLEM_HELP: Record<Problem, string> = {
  'harvest-error': 'The last metadata read from the store failed. Open a dataset to see the error and its logs, then refresh.',
  'missing-filters': "◇ marks datasets where a homepage filter has no column assigned, or one that cannot be used. Set it on the dataset's Field mapping tab.",
  'not-harvested': 'Metadata has never been read from the store. Open a dataset and refresh it.',
  'strata-unknown': "The strata read failed or hasn't run. Refresh the dataset, then check its Strata tab.",
  'no-strata': "No strata tables, so grouped questions scan the raw data. See the dataset's Strata tab.",
  private: "Only admins and the listed roles can open these. Change access on the dataset's Overview tab.",
}

/** The dataset tab that fixes each problem; dataset links open there while the problem filter is on. */
export const PROBLEM_FIX: Record<Problem, { tab: string; section?: DiagnosticSection }> = {
  'harvest-error': { tab: 'overview' },
  'missing-filters': { tab: 'fields' },
  'not-harvested': { tab: 'overview' },
  'strata-unknown': { tab: 'strata' },
  'no-strata': { tab: 'strata' },
  private: { tab: 'overview' },
}

/** Link to a dataset, opening the tab that fixes `problem` when one is given. */
export function datasetHref(slug: string, problem: Problem | null): string {
  const base = `/admin/datasets/${slug}`
  if (!problem) return base
  const fix = PROBLEM_FIX[problem]
  return `${base}?tab=${fix.tab}${fix.section ? `&section=${fix.section}` : ''}`
}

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
  { query, problem, includeEmpty = false }: { query: string; problem: Problem | null; includeEmpty?: boolean },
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

  // With includeEmpty and no filter on, every collection gets a heading, so an empty one can still be opened (and deleted).
  if (includeEmpty && !q && !problem) {
    for (const c of collections) if (!groups.has(c.id)) groups.set(c.id, { id: c.id, name: c.name, datasets: [], cells: null })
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
