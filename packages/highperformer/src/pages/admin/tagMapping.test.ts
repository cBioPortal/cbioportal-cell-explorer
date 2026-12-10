import { describe, expect, it } from 'vitest'
import { datasetNearMisses, facetCoverage, matchFacets, nearMisses, otherColumns, unusedColumns } from './tagMapping'
import type { AdminDataset, FacetDefinition, ObsColumn } from './types'

const facets: FacetDefinition[] = [
  { key: 'tissue', label: 'Tissue', order: 10, columns: ['tissue', 'organ'] },
  { key: 'cell_type', label: 'Cell type', order: 20, columns: ['cell_type', 'author_cell_type'] },
  { key: 'donor', label: 'Donor', order: 30, columns: ['donor_id', 'patient'] },
]

const col = (name: string, dtype: ObsColumn['dtype'] = 'categorical', values: string[] = []): ObsColumn => ({
  name,
  dtype,
  values,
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
  dataset('a', [col('tissue'), col('author_cell_type'), col('cell_type'), col('donor_id'), col('Tissue'), col('leiden')]),
  dataset('b', [col('organ'), col('cell_type'), col('Patient'), col('total_counts', 'numeric'), col('leiden')]),
  dataset('c', [col('tissue'), col('leiden', 'numeric')]),
  dataset('never', null),
]

describe('matchFacets', () => {
  it('lists matching columns per filter in definition order', () => {
    const m = matchFacets(datasets[0], facets)!
    expect(m.tissue.map((c) => c.name)).toEqual(['tissue'])
    expect(m.cell_type.map((c) => c.name)).toEqual(['cell_type', 'author_cell_type'])
    expect(m.donor.map((c) => c.name)).toEqual(['donor_id'])
  })

  it('is exact and case-sensitive', () => {
    expect(matchFacets(datasets[1], facets)!.donor).toEqual([])
  })

  it('returns null when the columns are unknown', () => {
    expect(matchFacets(datasets[3], facets)).toBeNull()
  })
})

describe('facetCoverage', () => {
  it('counts covered datasets and conflicts among datasets with known columns', () => {
    expect(facetCoverage(datasets, facets)).toEqual({
      tissue: { covered: 3, known: 3, conflicts: 0 },
      cell_type: { covered: 2, known: 3, conflicts: 1 },
      donor: { covered: 1, known: 3, conflicts: 0 },
    })
  })
})

describe('nearMisses', () => {
  it('finds unmapped columns that differ from a filter column only by case or separators', () => {
    const misses = nearMisses(datasets, facets)
    expect(misses.map((m) => [m.name, m.target, m.facetLabel, m.datasets.map((d) => d.slug)])).toEqual([
      ['Patient', 'patient', 'Donor', ['b']],
      ['Tissue', 'tissue', 'Tissue', ['a']],
    ])
  })
})

describe('unusedColumns', () => {
  it('lists unmapped columns, most common first, without near misses', () => {
    const cols = unusedColumns(datasets, facets)
    expect(cols.map((c) => [c.name, c.kind, c.datasets.length])).toEqual([
      ['leiden', 'mixed', 3],
      ['total_counts', 'numeric', 1],
    ])
  })
})

describe('datasetNearMisses', () => {
  it('groups one dataset’s near-miss columns by filter', () => {
    expect(datasetNearMisses(datasets[0], facets)).toEqual({ tissue: [col('Tissue')] })
    expect(datasetNearMisses(datasets[1], facets)).toEqual({ donor: [col('Patient')] })
    expect(datasetNearMisses(datasets[2], facets)).toEqual({})
  })
})

describe('otherColumns', () => {
  it('lists a dataset’s columns that neither match nor nearly match a filter', () => {
    expect(otherColumns(datasets[0], facets).map((c) => c.name)).toEqual(['leiden'])
    expect(otherColumns(datasets[1], facets).map((c) => c.name)).toEqual(['leiden', 'total_counts'])
  })
})
