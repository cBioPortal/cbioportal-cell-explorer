import { describe, expect, it } from 'vitest'
import { canEdit, filterCoverage, filterState, needsAttention, suggestionsFor, usedBy } from './filterMapping'
import type { AdminDataset, AdminFilter, FacetDefinition, ObsColumn } from './types'

const facets: FacetDefinition[] = [
  { key: 'tissue', label: 'Tissue', order: 10, canonical: 'tissue', suggested: ['organ', 'tissue_site'] },
  { key: 'cell_type', label: 'Cell type', order: 20, canonical: 'cell_type', suggested: ['celltype', 'author_cell_type'] },
  { key: 'disease', label: 'Disease', order: 30, canonical: 'disease', suggested: ['condition'] },
  { key: 'assay', label: 'Assay', order: 40, canonical: 'assay', suggested: [] },
]
const [tissue, cellType, disease] = facets

const col = (name: string, facet: string | null = null, values: string[] | null = ['x']): ObsColumn => ({
  name,
  dtype: 'categorical',
  values,
  facet,
})

function dataset(columns: ObsColumn[] | null, facet_columns: Record<string, string | null> = {}): AdminDataset {
  return {
    id: 'd',
    slug: 'd',
    name: 'd',
    facet_columns,
    metadata: columns == null ? null : { obs_columns: columns, status: 'ok' },
  } as unknown as AdminDataset
}

function failedFirst(): AdminDataset {
  return {
    id: 'f', slug: 'f', name: 'f', facet_columns: {},
    metadata: { status: 'error', fetched_at: null, obs_columns: [] },
  } as unknown as AdminDataset
}

describe('filterState', () => {
  it('auto when no setting and a column is tagged', () => {
    const c = col('cell_type', 'cell_type')
    expect(filterState(dataset([c]), cellType)).toEqual({ kind: 'auto', column: c })
  })
  it('set when the chosen column is the tagged one', () => {
    const c = col('author_cell_type', 'cell_type')
    expect(filterState(dataset([c], { cell_type: 'author_cell_type' }), cellType)).toEqual({ kind: 'set', column: c })
  })
  it('none when set to null', () => {
    expect(filterState(dataset([col('disease', 'disease')], { disease: null }), disease)).toEqual({ kind: 'none' })
  })
  it('broken when the chosen column is gone', () => {
    expect(filterState(dataset([col('x')], { cell_type: 'gone' }), cellType)).toMatchObject({ kind: 'broken', name: 'gone' })
  })
  it('broken when the chosen column is ineligible', () => {
    const d = dataset([col('author_cell_type', null, null)], { cell_type: 'author_cell_type' })
    expect(filterState(d, cellType)).toMatchObject({ kind: 'broken', name: 'author_cell_type' })
  })
  it('missing with a suggestion', () => {
    const author = col('author_cell_type')
    const d = dataset([col('cell_type', null, null), author])
    expect(filterState(d, cellType)).toEqual({ kind: 'missing', suggestion: author })
  })
  it('skips suggestions already feeding another filter', () => {
    const used = col('author_cell_type', 'tissue')
    expect(filterState(dataset([used]), cellType)).toEqual({ kind: 'missing', suggestion: null })
    const free = col('Cell Type')
    expect(filterState(dataset([used, free]), cellType)).toEqual({ kind: 'missing', suggestion: free })
    expect(filterState(dataset([used, free], { cell_type: 'gone' }), cellType)).toMatchObject({ kind: 'broken', suggestion: free })
  })
  it('missing without a suggestion', () => {
    expect(filterState(dataset([col('leiden')]), cellType)).toEqual({ kind: 'missing', suggestion: null })
  })
  it('unknown without metadata', () => {
    expect(filterState(dataset(null), cellType)).toEqual({ kind: 'unknown' })
  })
  it('unknown when the first harvest failed', () => {
    expect(filterState(failedFirst(), cellType)).toEqual({ kind: 'unknown' })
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

describe('coverage and attention', () => {
  const a = dataset([col('author_cell_type', 'cell_type')], { cell_type: 'author_cell_type' })
  const b = dataset([col('x')], { cell_type: null })
  const c = dataset([col('x')])
  const fs = [cellType]
  it('counts per filter', () => {
    expect(filterCoverage([a, b, c, dataset(null)], fs)).toEqual({
      cell_type: { fed: 1, known: 3, set: 1, none: 1, broken: 0 },
    })
  })
  it('flags missing or broken', () => {
    expect(needsAttention(a, fs)).toBe(false)
    expect(needsAttention(b, fs)).toBe(false)
    expect(needsAttention(c, fs)).toBe(true)
    expect(needsAttention(dataset([col('x')], { cell_type: 'gone' }), fs)).toBe(true)
  })
})

describe('usedBy', () => {
  it('names the other filter a column feeds', () => {
    const d = dataset([col('author_cell_type', 'cell_type')])
    expect(usedBy(d, facets, 'author_cell_type', 'tissue')).toBe('Cell type')
    expect(usedBy(d, facets, 'author_cell_type', 'cell_type')).toBeNull()
    expect(usedBy(d, facets, 'nope', 'tissue')).toBeNull()
  })

  it('names a turned-off filter that still stores the column', () => {
    const d = dataset([col('condition')], { disease: 'condition' })
    const filters = [{ ...disease, enabled: false }] as unknown as AdminFilter[]
    expect(usedBy(d, facets, 'condition', 'tissue', filters)).toBe('Disease (off)')
    expect(usedBy(d, facets, 'condition', 'disease', filters)).toBeNull()
    expect(usedBy(d, facets, 'condition', 'tissue')).toBeNull()
  })
})

describe('filterState with a turned-off holder', () => {
  it('does not suggest a column stored for another filter', () => {
    const d2 = dataset([col('condition'), col('organ')], { disease: 'condition' })
    expect(filterState(d2, { ...tissue, suggested: ['condition', 'organ'] })).toEqual({ kind: 'missing', suggestion: col('organ') })
  })
})

describe('failed first harvest', () => {
  it('is not counted in coverage and does not need attention', () => {
    const f = failedFirst()
    expect(filterCoverage([f], [cellType])[cellType.key].known).toBe(0)
    expect(needsAttention(f, [cellType])).toBe(false)
  })
})
