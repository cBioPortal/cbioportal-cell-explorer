import { describe, expect, it } from 'vitest'
import { boundColumns, nearMisses, otherColumns, unboundIn } from './tagMapping'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

const field = (key: string, label: string, canonical: string, suggested: string[], filter: AdminField['filter'] = null): AdminField =>
  ({ key, label, kind: 'schema', canonical, suggested, description: null, filter }) as AdminField

// Donor is not a filter: suggestions come from every field.
const fields = [
  field('tissue', 'Tissue', 'tissue', ['organ'], { order: 10, enabled: true }),
  field('cell_type', 'Cell type', 'cell_type', ['author_cell_type'], { order: 20, enabled: true }),
  field('donor', 'Donor', 'donor_id', ['patient']),
]

const col = (name: string, dtype: ObsColumn['dtype'] = 'categorical'): ObsColumn => ({
  name,
  dtype,
  values: dtype === 'categorical' ? [] : null,
})

type B = Partial<FieldBinding> & { field: string }
const bind = (x: B): FieldBinding => ({ state: 'auto', column: null, constant: null, values: null, problem: null, ...x })

function dataset(slug: string, columns: ObsColumn[] | null, bindings: B[] = []): AdminDataset {
  return {
    id: slug,
    slug,
    name: slug,
    bindings: bindings.map(bind),
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok' },
  } as unknown as AdminDataset
}

const datasets = [
  dataset(
    'a',
    [col('tissue'), col('author_cell_type'), col('cell_type'), col('donor_id'), col('Tissue'), col('leiden')],
    [{ field: 'tissue', column: 'tissue' }, { field: 'cell_type', column: 'cell_type' }, { field: 'donor', column: 'donor_id' }],
  ),
  dataset(
    'b',
    [col('organ'), col('cell_type'), col('Patient'), col('total_counts', 'numeric'), col('leiden')],
    [{ field: 'tissue', state: 'column', column: 'organ' }, { field: 'cell_type', column: 'cell_type' }, { field: 'donor', state: 'column', column: 'gone', problem: 'missing' }],
  ),
  dataset('c', [col('tissue'), col('leiden', 'numeric')], [{ field: 'tissue', column: 'tissue' }]),
  dataset('never', null),
]

describe('boundColumns', () => {
  it('is the columns that clean bindings use', () => {
    expect([...boundColumns(datasets[1])].sort()).toEqual(['cell_type', 'organ'])
  })
})

describe('nearMisses', () => {
  it('aggregates suggested unbound columns across datasets, for any field', () => {
    const misses = nearMisses(datasets, fields)
    expect(misses.map((m) => [m.name, m.fieldLabel, m.datasets.map((d) => d.slug)])).toEqual([
      ['author_cell_type', 'Cell type', ['a']],
      ['Patient', 'Donor', ['b']],
      ['Tissue', 'Tissue', ['a']],
    ])
    expect(misses.map((m) => m.fieldKey)).toEqual(['cell_type', 'donor', 'tissue'])
  })
})

describe('unboundIn', () => {
  it('lists the datasets where a column is unbound, and its kind', () => {
    const s = unboundIn(datasets, 'leiden')
    expect(s.datasets.map((d) => d.slug)).toEqual(['a', 'b', 'c'])
    expect(s.kind).toBe('mixed')
    expect(unboundIn(datasets, 'tissue').datasets).toEqual([])
    expect(unboundIn(datasets, 'total_counts').kind).toBe('numeric')
  })
})

describe('otherColumns', () => {
  it('lists a dataset’s columns bound to no field', () => {
    expect(otherColumns(datasets[0]).map((c) => c.name)).toEqual(['author_cell_type', 'leiden', 'Tissue'])
    expect(otherColumns(datasets[1]).map((c) => c.name)).toEqual(['leiden', 'Patient', 'total_counts'])
  })
})
