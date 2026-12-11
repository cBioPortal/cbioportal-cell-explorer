import { describe, expect, it } from 'vitest'
import { nearMisses, otherColumns, unusedColumns } from './tagMapping'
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

describe('nearMisses', () => {
  it('aggregates suggested untagged columns across datasets', () => {
    const misses = nearMisses(datasets, facets)
    expect(misses.map((m) => [m.name, m.facetLabel, m.datasets.map((d) => d.slug)])).toEqual([
      ['author_cell_type', 'Cell type', ['a']],
      ['Patient', 'Donor', ['b']],
      ['Tissue', 'Tissue', ['a']],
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

  it('skips a name tagged or suggested in any dataset, even where it is neither', () => {
    // In d, `Tissue` is numeric (not suggested) and `organ` has no values (not
    // suggested); elsewhere one is suggested and the other tagged.
    const d = dataset('d', [col('Tissue', null, 'numeric'), { ...col('organ'), values: null }, col('leiden')])
    expect(unusedColumns([...datasets, d], facets).map((c) => c.name)).toEqual(['leiden', 'total_counts'])
  })
})

describe('otherColumns', () => {
  it('lists a dataset’s columns that are neither tagged nor suggested', () => {
    expect(otherColumns(datasets[0], facets).map((c) => c.name)).toEqual(['leiden'])
    expect(otherColumns(datasets[1], facets).map((c) => c.name)).toEqual(['leiden', 'total_counts'])
  })
})
