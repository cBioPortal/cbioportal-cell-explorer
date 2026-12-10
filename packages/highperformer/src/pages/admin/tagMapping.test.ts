import { describe, expect, it } from 'vitest'
import { datasetNearMisses, facetCoverage, matchFacets, nearMisses, otherColumns, unusedColumns } from './tagMapping'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

const facets: FacetDefinition[] = [
  { key: 'tissue', label: 'Tissue', order: 10, canonical: 'tissue', suggested: ['organ'] },
  { key: 'cell_type', label: 'Cell type', order: 20, canonical: 'cell_type', suggested: ['author_cell_type'] },
  { key: 'donor', label: 'Donor', order: 30, canonical: 'donor_id', suggested: ['patient'] },
]

const col = (name: string, facet: string | null = null, dtype: ObsColumn['dtype'] = 'categorical'): ObsColumn => ({
  name,
  dtype,
  values: dtype === 'categorical' ? [] : null,
  facet,
})

function dataset(slug: string, columns: ObsColumn[] | null): AdminDataset {
  return {
    id: slug,
    slug,
    name: slug,
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok' },
  } as unknown as AdminDataset
}

const datasets = [
  dataset('a', [col('tissue', 'tissue'), col('author_cell_type'), col('cell_type', 'cell_type'), col('donor_id', 'donor'), col('Tissue'), col('leiden')]),
  dataset('b', [col('organ', 'tissue'), col('cell_type', 'cell_type'), col('Patient'), col('total_counts', null, 'numeric'), col('leiden')]),
  dataset('c', [col('tissue', 'tissue'), col('leiden', null, 'numeric')]),
  dataset('never', null),
]

describe('matchFacets', () => {
  it('lists the tagged column per filter', () => {
    const m = matchFacets(datasets[0], facets)!
    expect(m.tissue.map((c) => c.name)).toEqual(['tissue'])
    expect(m.cell_type.map((c) => c.name)).toEqual(['cell_type'])
    expect(matchFacets(datasets[1], facets)!.donor).toEqual([])
  })
  it('returns null when the columns are unknown', () => {
    expect(matchFacets(datasets[3], facets)).toBeNull()
  })
})

describe('facetCoverage', () => {
  it('counts datasets with a tagged column among those with known columns', () => {
    expect(facetCoverage(datasets, facets)).toEqual({
      tissue: { covered: 3, known: 3, conflicts: 0 },
      cell_type: { covered: 2, known: 3, conflicts: 0 },
      donor: { covered: 1, known: 3, conflicts: 0 },
    })
  })
})

describe('nearMisses', () => {
  it('aggregates suggested untagged columns across datasets', () => {
    const misses = nearMisses(datasets, facets)
    expect(misses.map((m) => [m.name, m.target, m.facetLabel, m.datasets.map((d) => d.slug)])).toEqual([
      ['author_cell_type', 'cell_type', 'Cell type', ['a']],
      ['Patient', 'donor_id', 'Donor', ['b']],
      ['Tissue', 'tissue', 'Tissue', ['a']],
    ])
  })
})

describe('unusedColumns', () => {
  it('lists columns neither tagged nor suggested, most common first', () => {
    const cols = unusedColumns(datasets, facets)
    expect(cols.map((c) => [c.name, c.kind, c.datasets.length])).toEqual([
      ['leiden', 'mixed', 3],
      ['total_counts', 'numeric', 1],
    ])
  })
})

describe('datasetNearMisses', () => {
  it('groups one dataset’s suggested columns by filter', () => {
    expect(datasetNearMisses(datasets[0], facets)).toEqual({
      tissue: [col('Tissue')],
      cell_type: [col('author_cell_type')],
    })
    expect(datasetNearMisses(datasets[1], facets)).toEqual({ donor: [col('Patient')] })
    expect(datasetNearMisses(datasets[2], facets)).toEqual({})
  })
})

describe('otherColumns', () => {
  it('lists a dataset’s columns that are neither tagged nor suggested', () => {
    expect(otherColumns(datasets[0], facets).map((c) => c.name)).toEqual(['leiden'])
    expect(otherColumns(datasets[1], facets).map((c) => c.name)).toEqual(['leiden', 'total_counts'])
  })
})
