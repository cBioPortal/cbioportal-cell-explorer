import { describe, expect, it } from 'vitest'
import {
  NO_FILTER,
  datasetHref,
  displayName,
  fixFor,
  groupDatasets,
  listReadiness,
  matchesFilter,
  statusCounts,
  readinessBySlug,
  summarise,
} from './datasetGroups'
import type { Conformance } from './conformanceApi'
import type { AdminCollection, AdminDataset, AdminField } from './types'

const conf = (level: Conformance['level']): Conformance => ({ schema_version: '', level, missing: {} })
const listStatuses = (d: AdminDataset, f: AdminField[], c: Map<string, Conformance> | 'error' | undefined) => listReadiness(d, f, c).statuses

const facets = [
  { key: 'tissue', label: 'Tissue', canonical: 'tissue', suggested: [], filter: { order: 0, enabled: true } },
  { key: 'assay', label: 'Assay', canonical: 'assay', suggested: [], filter: { order: 1, enabled: true } },
] as unknown as AdminField[]

const col = (name: string) => ({ name, dtype: 'categorical', values: ['a'] })
const auto = (field: string, column: string | null) =>
  ({ field, state: 'auto', column, constant: null, values: null, problem: null }) as const

type Metadata = NonNullable<AdminDataset['metadata']>

function metadata(overrides: Partial<Metadata> = {}): Metadata {
  return {
    n_obs: 1000,
    n_vars: 20000,
    strata: { schema_version: '1', atomic: null, coarse: [{ slug: 'x', axes: ['x'], n_strata: 2 }] },
    last_attempt_at: '2026-12-01T00:00:00',
    fetched_at: '2026-12-01T00:00:00',
    status: 'ok',
    error: null,
    ...overrides,
  } as Metadata
}

function dataset(overrides: Partial<AdminDataset>): AdminDataset {
  return {
    id: overrides.slug ?? 'id',
    datasource_id: 'src',
    collection_id: null,
    name: 'Name',
    slug: 'slug',
    path: 'p',
    description: null,
    is_public: true,
    required_roles: [],
    prompt_addendum: null,
    default_view: null,
    chat_enabled: false,
    anonymous_chat: false,
    mcp_enabled: false,
    primary_status: 'primary',
    derived_from: [],
    bindings: [],
    metadata: metadata(),
    ...overrides,
  }
}

const collections = [
  { id: 'c1', name: 'HTAN Neuroblastoma' },
  { id: 'c2', name: 'Atlas B' },
] as AdminCollection[]

const datasets = [
  dataset({ slug: 'nb-all', name: 'HTAN Neuroblastoma — All Cells', collection_id: 'c1', metadata: metadata({ n_obs: 300 }) }),
  dataset({ slug: 'nb-mac', name: 'HTAN Neuroblastoma — Macrophages', collection_id: 'c1', metadata: metadata({ n_obs: 100 }) }),
  dataset({ slug: 'b-one', name: 'Atlas B one', collection_id: 'c2', is_public: false }),
  dataset({ slug: 'loose', name: 'Loose', metadata: metadata({ status: 'error', error: 'boom', strata: null }) }),
  dataset({ slug: 'never', name: 'Never', metadata: null }),
  dataset({ slug: 'nostrata', name: 'No strata', collection_id: 'c2', metadata: metadata({ strata: { schema_version: null, atomic: null, coarse: [] } }) }),
  dataset({ slug: 'unk', name: 'Unknown strata', collection_id: 'c2', metadata: metadata({ strata: null }) }),
]

describe('displayName', () => {
  it('drops a leading collection name and separator', () => {
    expect(displayName('HTAN Neuroblastoma — All Cells', 'HTAN Neuroblastoma')).toBe('All Cells')
    expect(displayName('HTAN Neuroblastoma - All Cells', 'HTAN Neuroblastoma')).toBe('All Cells')
    expect(displayName('HTAN Neuroblastoma: All Cells', 'HTAN Neuroblastoma')).toBe('All Cells')
  })

  it('keeps names that only start with the collection words', () => {
    expect(displayName('Atlas B one', 'Atlas B')).toBe('Atlas B one')
    expect(displayName('Atlas B', 'Atlas B')).toBe('Atlas B')
    expect(displayName('Loose', null)).toBe('Loose')
  })
})

describe('summarise', () => {
  it('counts datasets, cells and collections in use', () => {
    expect(summarise(datasets)).toEqual({ datasets: 7, cells: 300 + 100 + 1000 * 4, collections: 2 })
  })
})

describe('statusCounts', () => {
  it('counts each dataset once per section', () => {
    const list = [
      dataset({ slug: 'a', chat_enabled: true }),
      dataset({ slug: 'b', metadata: null }),
      dataset({ slug: 'c', chat_enabled: false, is_public: false }),
    ]
    const ready = readinessBySlug(list, [], new Map([['a', conf('harmonised')], ['c', conf('described')]]))
    const counts = statusCounts(list, (d) => ready.get(d.slug)!.statuses)
    expect(counts.explore).toMatchObject({ ready: 2, 'not-harvested': 1 })
    expect(counts.metadata).toMatchObject({ mapped: 1, linked: 1, blocked: 1 })
    expect(counts.chat).toMatchObject({ fast: 1, off: 1, blocked: 1 })
    expect(counts.access).toEqual({ public: 2, private: 1 })
  })

  it('levels not loaded leave metadata unknown', () => {
    for (const levels of ['error', undefined] as const) {
      expect(listStatuses(dataset({ slug: 'a' }), facets, levels).metadata).toBe('unknown')
    }
  })
})

describe('missing filters', () => {
  const withCols = (slug: string, cols: string[]) =>
    dataset({
      slug,
      bindings: facets.map((f) => auto(f.key, cols.includes(f.key) ? f.key : null)),
      metadata: metadata({ obs_columns: cols.map(col) } as Partial<Metadata>),
    })

  it('a filter nothing is bound to counts as unset, as on the dataset page', () => {
    const unbound = dataset({ slug: 'u', bindings: [], metadata: metadata({ obs_columns: [col('tissue')] } as Partial<Metadata>) })
    expect(listStatuses(unbound, facets, undefined).explore).toBe('filters-unset')
  })

  it('count as unset filters in Explore', () => {
    expect(listStatuses(withCols('one-missing', ['tissue']), facets, undefined).explore).toBe('filters-unset')
    expect(listStatuses(withCols('all-set', ['tissue', 'assay']), facets, undefined).explore).toBe('ready')
  })
})

describe('matchesFilter', () => {
  it('ANDs the sections and access', () => {
    const slow = dataset({ slug: 's', chat_enabled: true, metadata: metadata({ strata: { schema_version: '1', atomic: null, coarse: [] } }) })
    const privateSlow = { ...slow, slug: 'p', is_public: false }
    const fast = dataset({ slug: 'f', chat_enabled: true })
    const keep = (f: typeof NO_FILTER) =>
      [slow, privateSlow, fast].filter((d) => matchesFilter(d, listStatuses(d, facets, undefined), f)).map((d) => d.slug)
    expect(keep(NO_FILTER)).toEqual(['s', 'p', 'f'])
    expect(keep({ ...NO_FILTER, chat: 'slow' })).toEqual(['s', 'p'])
    expect(keep({ ...NO_FILTER, chat: 'slow', access: 'private' })).toEqual(['p'])
    expect(keep({ ...NO_FILTER, access: 'public' })).toEqual(['s', 'f'])
  })
})

describe('fixFor', () => {
  const s = { explore: 'ready', metadata: 'linked', chat: 'slow' } as const
  it("opens the first filtered section's tab", () => {
    expect(fixFor(s, { ...NO_FILTER, metadata: 'linked' })).toEqual({ tab: 'ontology' })
    expect(fixFor(s, { ...NO_FILTER, chat: 'slow' })).toEqual({ tab: 'strata' })
    expect(fixFor(s, { ...NO_FILTER, access: 'private' })).toEqual({ tab: 'overview' })
    expect(fixFor(s, { ...NO_FILTER, explore: 'ready' })).toBeUndefined()
    expect(fixFor(s, NO_FILTER)).toBeUndefined()
    expect(datasetHref('x', { tab: 'strata' })).toBe('/admin/datasets/x?tab=strata')
    expect(datasetHref('x')).toBe('/admin/datasets/x')
    expect(datasetHref('x', { tab: 'ontology', field: 'disease' })).toBe('/admin/datasets/x?tab=ontology&field=disease')
  })
})

describe('groupDatasets', () => {
  it('groups by collection name with no collection last', () => {
    const groups = groupDatasets(datasets, collections, { query: '' })
    expect(groups.map((g) => g.name)).toEqual(['Atlas B', 'HTAN Neuroblastoma', null])
    const nb = groups[1]
    expect(nb.datasets.map((d) => d.slug)).toEqual(['nb-all', 'nb-mac'])
    expect(nb.cells).toBe(400)
  })

  it('lists empty collections when asked, unless a search or problem filter is on', () => {
    const withEmpty = [...collections, { id: 'c3', name: 'Empty one' } as AdminCollection]
    expect(groupDatasets(datasets, withEmpty, { query: '' }).map((g) => g.name)).not.toContain('Empty one')
    const all = groupDatasets(datasets, withEmpty, { query: '', includeEmpty: true })
    expect(all.map((g) => g.name)).toEqual(['Atlas B', 'Empty one', 'HTAN Neuroblastoma', null])
    expect(all[1]).toMatchObject({ id: 'c3', datasets: [], cells: null })
    expect(groupDatasets(datasets, withEmpty, { query: 'atlas', includeEmpty: true }).map((g) => g.name)).not.toContain('Empty one')
    expect(groupDatasets(datasets, withEmpty, { query: '', keep: (d) => !d.is_public, includeEmpty: true }).map((g) => g.name)).not.toContain('Empty one')
  })

  it('leaves cells unknown when no dataset in the group reports a count', () => {
    const groups = groupDatasets(datasets, collections, { query: 'never' })
    expect(groups[0].cells).toBeNull()
  })

  it('search matches name, slug or collection and drops empty groups', () => {
    expect(groupDatasets(datasets, collections, { query: 'macro' }).map((g) => g.name)).toEqual([
      'HTAN Neuroblastoma',
    ])
    expect(groupDatasets(datasets, collections, { query: 'NB-ALL' })[0].datasets).toHaveLength(1)
    expect(groupDatasets(datasets, collections, { query: 'atlas b' })[0].datasets).toHaveLength(3)
  })

  it('keeps only the datasets a filter matches', () => {
    const groups = groupDatasets(datasets, collections, { query: '', keep: (d) => d.slug === 'loose' })
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBeNull()
    expect(groups[0].datasets.map((d) => d.slug)).toEqual(['loose'])
  })

  it('a filter that matches nothing lists no groups, not empty collections', () => {
    expect(groupDatasets(datasets, collections, { query: '', keep: () => false, includeEmpty: true })).toEqual([])
  })
})
