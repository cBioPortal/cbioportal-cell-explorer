import { collectionName } from './adminFormat'
import type { CoverageConformance } from './conformanceApi'
import { readiness, type Readiness } from './readiness'
import {
  SECTION_KEYS,
  STATUS_INFO,
  statusInfo,
  type ChatStatus,
  type ExploreStatus,
  type MetadataStatus,
  type SectionStatuses,
} from './readinessSections'
import type { AdminStore } from './storesApi'
import type { AdminCollection, AdminDataset, AdminField } from './types'
import type { DiagnosticSection } from './tabs/DiagnosticsTab'

/** The list's filter: a status per readiness section and an access, each null for "Any". */
export interface ReadinessFilter {
  explore: ExploreStatus | null
  metadata: MetadataStatus | null
  chat: ChatStatus | null
  access: 'public' | 'private' | null
}

export const NO_FILTER: ReadinessFilter = { explore: null, metadata: null, chat: null, access: null }

// On the list each dataset is described by its live store.
const LIVE = { is_active: true, explorable_problems: [] } as unknown as AdminStore

/** A dataset's readiness on the list: the dataset page's own sections, with conformance from coverage. */
export function listReadiness(d: AdminDataset, facets: AdminField[], coverage: CoverageConformance): Readiness {
  return readiness(d, LIVE, facets, coverage instanceof Map ? coverage.get(d.slug) : undefined)
}

/** Each dataset's readiness by slug, worked out once for the list. */
export function readinessBySlug(datasets: AdminDataset[], facets: AdminField[], coverage: CoverageConformance): Map<string, Readiness> {
  return new Map(datasets.map((d) => [d.slug, listReadiness(d, facets, coverage)]))
}

const zeros = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>

export function statusCounts(datasets: AdminDataset[], statusOf: (d: AdminDataset) => SectionStatuses) {
  const counts = {
    explore: zeros(Object.keys(STATUS_INFO.explore) as ExploreStatus[]),
    metadata: zeros(Object.keys(STATUS_INFO.metadata) as MetadataStatus[]),
    chat: zeros(Object.keys(STATUS_INFO.chat) as ChatStatus[]),
    access: zeros<'public' | 'private'>(['public', 'private']),
  }
  for (const d of datasets) {
    const s = statusOf(d)
    counts.explore[s.explore] += 1
    counts.metadata[s.metadata] += 1
    counts.chat[s.chat] += 1
    counts.access[d.is_public ? 'public' : 'private'] += 1
  }
  return counts
}

export function matchesFilter(d: AdminDataset, s: SectionStatuses, f: ReadinessFilter): boolean {
  return (
    (f.explore == null || s.explore === f.explore) &&
    (f.metadata == null || s.metadata === f.metadata) &&
    (f.chat == null || s.chat === f.chat) &&
    (f.access == null || (f.access === 'public') === d.is_public)
  )
}

/** The tab that fixes what the filter picks out: the first filtered section with something to do, else access. */
export function fixFor(s: SectionStatuses, f: ReadinessFilter): { tab: string; section?: DiagnosticSection } | undefined {
  for (const key of SECTION_KEYS) {
    if (f[key] == null) continue
    const fix = statusInfo(key, s[key]).fix
    if (fix) return fix
  }
  return f.access === 'private' ? { tab: 'overview' } : undefined
}

/** Link to a dataset, opening the tab given (and its section or field). */
export function datasetHref(slug: string, fix?: { tab: string; section?: DiagnosticSection; field?: string }): string {
  const base = `/admin/datasets/${slug}`
  if (!fix) return base
  const p = new URLSearchParams({ tab: fix.tab })
  if (fix.section) p.set('section', fix.section)
  if (fix.field) p.set('field', fix.field)
  return `${base}?${p}`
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
  { query, keep, includeEmpty = false }: { query: string; keep?: (d: AdminDataset) => boolean; includeEmpty?: boolean },
): DatasetGroup[] {
  const q = query.trim().toLowerCase()
  const groups = new Map<string | null, DatasetGroup>()

  for (const d of datasets) {
    const coll = collectionName(d.collection_id, collections)
    if (keep && !keep(d)) continue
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
  if (includeEmpty && !q && !keep) {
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
