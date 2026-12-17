import { describe, expect, it } from 'vitest'
import { homepageState, homepageText } from './homepageState'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

const tissue = { key: 'tissue', label: 'Tissue', kind: 'schema', canonical: 'tissue', suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: { order: 1, enabled: true } } as AdminField
const col = (name: string, values: string[]): ObsColumn => ({ name, dtype: 'categorical', values })
const b = (x: Partial<FieldBinding>): FieldBinding => ({ field: 'tissue', state: 'auto', column: null, constant: null, values: null, problem: null, ...x })

function dataset(id: string, columns: ObsColumn[] | null, binding: Partial<FieldBinding>): AdminDataset {
  return {
    id, slug: id, name: id,
    bindings: [b(binding)],
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok', fetched_at: '2026-12-01T00:00:00Z' },
  } as unknown as AdminDataset
}

describe('homepageState', () => {
  it('two or more values across datasets is shown', () => {
    const ds = [
      dataset('a', [col('tissue', ['lung'])], { column: 'tissue', values: ['lung'] }),
      dataset('b', [col('tissue', ['lung', 'liver'])], { column: 'tissue', values: ['lung', 'liver'] }),
    ]
    const s = homepageState(ds, tissue)
    expect(s).toEqual({ kind: 'shown', values: 2, datasets: 2 })
    expect(homepageText(s)).toBe('Shown · 2 values · 2 datasets')
  })

  it('one shared value is hidden', () => {
    const ds = ['a', 'b'].map((id) => dataset(id, [col('x', ['y'])], { state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] }))
    const s = homepageState(ds, tissue)
    expect(s).toEqual({ kind: 'one-value', value: 'Homo sapiens' })
    expect(homepageText(s)).toBe('Hidden: only one value (Homo sapiens)')
  })

  it('no values is hidden', () => {
    const ds = [dataset('a', [col('x', ['y'])], { state: 'none' }), dataset('b', null, { column: 'tissue', values: ['lung'] })]
    const s = homepageState(ds, tissue)
    expect(s).toEqual({ kind: 'no-values' })
    expect(homepageText(s)).toBe('Hidden: no dataset has values')
  })

  it('a constant counts even before the dataset is harvested, as the public filter values do', () => {
    const ds = [
      dataset('a', null, { state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] }),
      dataset('b', [col('organism', ['Mus musculus'])], { column: 'organism', values: ['Mus musculus'] }),
    ]
    expect(homepageState(ds, tissue)).toEqual({ kind: 'shown', values: 2, datasets: 2 })
  })
})
