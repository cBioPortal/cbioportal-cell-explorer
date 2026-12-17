import { describe, expect, it } from 'vitest'
import {
  canEdit,
  enabledFilters,
  filterCoverage,
  filterState,
  isEligible,
  needsAttention,
  suggestionsFor,
  usedBy,
} from './filterMapping'
import type { AdminDataset, AdminField, FieldBinding, ObsColumn } from './types'

const field = (key: string, label: string, suggested: string[], filter: AdminField['filter'] = null): AdminField =>
  ({ key, label, kind: 'schema', canonical: key, suggested, description: null, filter }) as AdminField

const tissue = field('tissue', 'Tissue', ['organ', 'tissue_site'], { order: 10, enabled: true })
const cellType = field('cell_type', 'Cell type', ['celltype', 'author_cell_type'], { order: 20, enabled: true })
const disease = field('disease', 'Disease', ['condition'], { order: 30, enabled: false })
const assay = field('assay', 'Assay', [], { order: 5, enabled: true })
const organism = field('organism', 'Organism', [])
const fields = [tissue, cellType, disease, assay, organism]

const col = (name: string, values: string[] | null = ['x']): ObsColumn => ({ name, dtype: 'categorical', values })

type B = Partial<FieldBinding> & { field: string }
const b = (x: B): FieldBinding => ({ state: 'auto', column: null, constant: null, values: null, problem: null, ...x })

function dataset(columns: ObsColumn[] | null, bindings: B[] = []): AdminDataset {
  return {
    id: 'd',
    slug: 'd',
    name: 'd',
    bindings: bindings.map(b),
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok' },
  } as unknown as AdminDataset
}

function failedFirst(): AdminDataset {
  return {
    id: 'f', slug: 'f', name: 'f', bindings: [b({ field: 'cell_type' })],
    metadata: { status: 'error', fetched_at: null, obs_columns: [] },
  } as unknown as AdminDataset
}

describe('filterState from bindings', () => {
  it('auto when the server resolved a column automatically', () => {
    const c = col('cell_type')
    expect(filterState(dataset([c], [{ field: 'cell_type', column: 'cell_type', values: ['x'] }]), cellType)).toEqual({ kind: 'auto', column: c })
  })
  it('set for an explicit column without a problem', () => {
    const c = col('author_cell_type')
    const d = dataset([c], [{ field: 'cell_type', state: 'column', column: 'author_cell_type', values: ['x'] }])
    expect(filterState(d, cellType)).toEqual({ kind: 'set', column: c })
  })
  it('constant carries the value', () => {
    const d = dataset([col('x')], [{ field: 'organism', state: 'constant', constant: 'Homo sapiens', values: ['Homo sapiens'] }])
    expect(filterState(d, organism)).toEqual({ kind: 'constant', value: 'Homo sapiens' })
  })
  it('none for a none binding', () => {
    expect(filterState(dataset([col('disease')], [{ field: 'disease', state: 'none' }]), disease)).toEqual({ kind: 'none' })
  })
  it('broken when the bound column is missing in this store', () => {
    const d = dataset([col('x')], [{ field: 'cell_type', state: 'column', column: 'gone', problem: 'missing' }])
    expect(filterState(d, cellType)).toMatchObject({ kind: 'broken', name: 'gone', problem: 'missing' })
  })
  it('broken when the bound column is ineligible', () => {
    const d = dataset([col('author_cell_type', null)], [{ field: 'cell_type', state: 'column', column: 'author_cell_type', problem: 'ineligible' }])
    expect(filterState(d, cellType)).toMatchObject({ kind: 'broken', name: 'author_cell_type', problem: 'ineligible' })
  })
  it('missing with a suggestion when auto finds nothing', () => {
    const author = col('author_cell_type')
    const d = dataset([col('cell_type', null), author], [{ field: 'cell_type' }])
    expect(filterState(d, cellType)).toEqual({ kind: 'missing', suggestion: author })
  })
  it('an explicit column binding with no column reads as missing', () => {
    const d = dataset([col('leiden')], [{ field: 'cell_type', state: 'column' }])
    expect(filterState(d, cellType)).toEqual({ kind: 'missing', suggestion: null })
  })
  it('skips suggestions another field holds', () => {
    const used = col('author_cell_type')
    const holder = { field: 'tissue', state: 'column' as const, column: 'author_cell_type', values: ['x'] }
    expect(filterState(dataset([used], [holder, { field: 'cell_type' }]), cellType)).toEqual({ kind: 'missing', suggestion: null })
    const free = col('Cell Type')
    expect(filterState(dataset([used, free], [holder, { field: 'cell_type' }]), cellType)).toEqual({ kind: 'missing', suggestion: free })
  })
  it('unknown without metadata, after a failed first harvest, or without a binding', () => {
    expect(filterState(dataset(null, [{ field: 'cell_type' }]), cellType)).toEqual({ kind: 'unknown' })
    expect(filterState(failedFirst(), cellType)).toEqual({ kind: 'unknown' })
    expect(filterState(dataset([col('x')]), cellType)).toEqual({ kind: 'unknown' })
  })
})

describe('suggestionsFor', () => {
  it('matches exactly after normalising, suggested names first', () => {
    const d = dataset(
      ['author_cell_type', 'Author Cell Type', 'Cell_Type', 'cell_type_ontology_term_id', 'compartments', 'cell_type'].map((n) => col(n)),
    )
    expect(suggestionsFor(d, cellType).map((c) => c.name)).toEqual(['author_cell_type', 'Author Cell Type', 'Cell_Type'])
  })
  it('orders tissue suggestions', () => {
    const d = dataset(['Tissue', 'organ', 'Tissue Site', 'tissue_type', 'site_biopsy'].map((n) => col(n)))
    expect(suggestionsFor(d, tissue).map((c) => c.name)).toEqual(['organ', 'Tissue', 'Tissue Site'])
  })
})

describe('isEligible', () => {
  it('needs recorded categorical values', () => {
    expect(isEligible(col('a'))).toBe(true)
    expect(isEligible(col('a', null))).toBe(false)
  })
  it('treats an ontology id column like any other column', () => {
    expect(isEligible(col('cell_type_ontology_term_id'))).toBe(true)
  })
})

describe('canEdit', () => {
  it('false when no column could be picked', () => {
    const c = { name: 'a', dtype: 'string', values: undefined } as ObsColumn
    expect(canEdit(dataset([c]))).toBe(false)
    expect(canEdit(dataset(null))).toBe(false)
  })
  it('true otherwise', () => {
    expect(canEdit(dataset([col('a')]))).toBe(true)
  })
})

describe('enabledFilters', () => {
  it('keeps turned-on filter fields in filter order', () => {
    expect(enabledFilters(fields).map((f) => f.key)).toEqual(['assay', 'tissue', 'cell_type'])
  })
})

describe('coverage and attention', () => {
  const a = dataset([col('author_cell_type')], [{ field: 'cell_type', state: 'column', column: 'author_cell_type', values: ['x'] }])
  const b2 = dataset([col('x')], [{ field: 'cell_type', state: 'none' }])
  const c = dataset([col('x')], [{ field: 'cell_type' }])
  const k = dataset([col('x')], [{ field: 'cell_type', state: 'constant', constant: 'T cell', values: ['T cell'] }])
  const gone = dataset([col('x')], [{ field: 'cell_type', state: 'column', column: 'gone', problem: 'missing' }])
  const fs = [cellType]
  it('counts per filter; a constant is fed and set by hand', () => {
    expect(filterCoverage([a, b2, c, k, gone, dataset(null)], fs)).toEqual({
      cell_type: { fed: 2, known: 5, set: 2, none: 1, broken: 1 },
    })
  })
  it('flags missing or broken', () => {
    expect(needsAttention(a, fs)).toBe(false)
    expect(needsAttention(b2, fs)).toBe(false)
    expect(needsAttention(k, fs)).toBe(false)
    expect(needsAttention(c, fs)).toBe(true)
    expect(needsAttention(gone, fs)).toBe(true)
  })
})

describe('usedBy', () => {
  it('names the other field whose binding holds the column', () => {
    const d = dataset([col('author_cell_type')], [{ field: 'cell_type', state: 'column', column: 'author_cell_type' }])
    expect(usedBy(d, fields, 'author_cell_type', 'tissue')).toBe('Cell type')
    expect(usedBy(d, fields, 'author_cell_type', 'cell_type')).toBeNull()
    expect(usedBy(d, fields, 'nope', 'tissue')).toBeNull()
  })

  it('marks a turned-off filter and names non-filter fields', () => {
    const d = dataset([col('condition'), col('organism')], [
      { field: 'disease', state: 'column', column: 'condition' },
      { field: 'organism', column: 'organism' },
    ])
    expect(usedBy(d, fields, 'condition', 'tissue')).toBe('Disease (off)')
    expect(usedBy(d, fields, 'organism', 'tissue')).toBe('Organism')
  })
})

describe('failed first harvest', () => {
  it('is not counted in coverage and does not need attention', () => {
    const f = failedFirst()
    expect(filterCoverage([f], [cellType])[cellType.key].known).toBe(0)
    expect(needsAttention(f, [cellType])).toBe(false)
  })
})
