import { describe, expect, it } from 'vitest'
import {
  PROBLEMS,
  PROBLEM_FIX,
  PROBLEM_HELP,
  displayName,
  groupDatasets,
  hasProblem,
  problemCounts,
  summarise,
} from './datasetGroups'
import type { AdminCollection, AdminDataset, AdminField } from './types'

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

describe('problemCounts', () => {
  it('counts each problem once, blaming a failed harvest not the strata', () => {
    expect(problemCounts(datasets, facets)).toEqual({
      'harvest-error': 1,
      'missing-filters': 0,
      'not-harvested': 1,
      'strata-unknown': 1,
      'no-strata': 1,
      private: 1,
    })
  })
})

describe('missing-filters', () => {
  const withCols = (slug: string, cols: string[]) =>
    dataset({
      slug,
      bindings: facets.map((f) => auto(f.key, cols.includes(f.key) ? f.key : null)),
      metadata: metadata({ obs_columns: cols.map(col) } as Partial<Metadata>),
    })

  it('counts a dataset with one missing filter, not never-harvested ones', () => {
    const list = [
      withCols('one-missing', ['tissue']),
      withCols('all-set', ['tissue', 'assay']),
      dataset({ slug: 'never', metadata: null }),
    ]
    expect(problemCounts(list, facets)['missing-filters']).toBe(1)
    expect(hasProblem(list[0], 'missing-filters', facets)).toBe(true)
    expect(hasProblem(list[2], 'missing-filters', facets)).toBe(false)
    const failed = dataset({ slug: 'failed', metadata: metadata({ status: 'error', fetched_at: null, obs_columns: [] } as Partial<Metadata>) })
    expect(hasProblem(failed, 'missing-filters', facets)).toBe(false)
    const groups = groupDatasets(list, [], { query: '', problem: 'missing-filters' }, facets)
    expect(groups[0].datasets.map((d) => d.slug)).toEqual(['one-missing'])
  })
})

describe('groupDatasets', () => {
  it('groups by collection name with no collection last', () => {
    const groups = groupDatasets(datasets, collections, { query: '', problem: null }, facets)
    expect(groups.map((g) => g.name)).toEqual(['Atlas B', 'HTAN Neuroblastoma', null])
    const nb = groups[1]
    expect(nb.datasets.map((d) => d.slug)).toEqual(['nb-all', 'nb-mac'])
    expect(nb.cells).toBe(400)
  })

  it('lists empty collections when asked, unless a search or problem filter is on', () => {
    const withEmpty = [...collections, { id: 'c3', name: 'Empty one' } as AdminCollection]
    expect(groupDatasets(datasets, withEmpty, { query: '', problem: null }, facets).map((g) => g.name)).not.toContain('Empty one')
    const all = groupDatasets(datasets, withEmpty, { query: '', problem: null, includeEmpty: true }, facets)
    expect(all.map((g) => g.name)).toEqual(['Atlas B', 'Empty one', 'HTAN Neuroblastoma', null])
    expect(all[1]).toMatchObject({ id: 'c3', datasets: [], cells: null })
    expect(groupDatasets(datasets, withEmpty, { query: 'atlas', problem: null, includeEmpty: true }, facets).map((g) => g.name)).not.toContain('Empty one')
    expect(groupDatasets(datasets, withEmpty, { query: '', problem: 'private', includeEmpty: true }, facets).map((g) => g.name)).not.toContain('Empty one')
  })

  it('leaves cells unknown when no dataset in the group reports a count', () => {
    const groups = groupDatasets(datasets, collections, { query: 'never', problem: null }, facets)
    expect(groups[0].cells).toBeNull()
  })

  it('search matches name, slug or collection and drops empty groups', () => {
    expect(groupDatasets(datasets, collections, { query: 'macro', problem: null }, facets).map((g) => g.name)).toEqual([
      'HTAN Neuroblastoma',
    ])
    expect(groupDatasets(datasets, collections, { query: 'NB-ALL', problem: null }, facets)[0].datasets).toHaveLength(1)
    expect(groupDatasets(datasets, collections, { query: 'atlas b', problem: null }, facets)[0].datasets).toHaveLength(3)
  })

  it('filters to one problem', () => {
    const groups = groupDatasets(datasets, collections, { query: '', problem: 'harvest-error' }, facets)
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBeNull()
    expect(groups[0].datasets.map((d) => d.slug)).toEqual(['loose'])
  })
})

describe('problem help', () => {
  it('every problem has help text and a fix tab', () => {
    expect(Object.keys(PROBLEM_HELP).sort()).toEqual([...PROBLEMS].sort())
    expect(Object.keys(PROBLEM_FIX).sort()).toEqual([...PROBLEMS].sort())
    expect(PROBLEM_FIX['missing-filters']).toEqual({ tab: 'fields' })
    expect(PROBLEM_FIX['no-strata']).toEqual({ tab: 'strata' })
    expect(PROBLEM_FIX.private).toEqual({ tab: 'overview' })
  })
})
