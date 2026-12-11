import { describe, it, expect } from 'vitest'
import {
  facetValuesFor,
  facetDefsFrom,
  labelForFacet,
  type ObsColumn,
} from './facetsFromMetadata'

const col = (o: Partial<ObsColumn> & { name: string }): ObsColumn => ({
  dtype: 'categorical',
  ...o,
})

describe('facetValuesFor', () => {
  it('keys values by the backend facet, not the column name', () => {
    const out = facetValuesFor([col({ name: 'tissue', facet: 'tissue', values: ['lung'] })])
    expect(out).toEqual({ tissue: ['lung'] })
  })

  it('ignores columns the backend did not mark as a facet', () => {
    expect(facetValuesFor([col({ name: 'Phase', values: ['G1', 'S'] })])).toEqual({})
  })

  it('ignores numeric columns even when marked', () => {
    const out = facetValuesFor([
      col({ name: 'percent.mt', dtype: 'numeric', facet: 'percent', values: ['1'] }),
    ])
    expect(out).toEqual({})
  })

  it('ignores columns whose values were capped away', () => {
    const out = facetValuesFor([
      col({ name: 'observation_joinid', facet: 'obs', cardinality: 927205, values: null }),
    ])
    expect(out).toEqual({})
  })

  it('prefers the column named like the facet over an author variant', () => {
    // Real shape: both claim cell_type, with incompatible vocabularies.
    const out = facetValuesFor([
      col({ name: 'author_cell_type', facet: 'cell_type', values: ['AE1', 'AT1'] }),
      col({ name: 'cell_type', facet: 'cell_type', values: ['B cell', 'fibroblast'] }),
    ])
    expect(out.cell_type).toEqual(['B cell', 'fibroblast'])
  })

  it('falls back to the author variant when no canonical column exists', () => {
    const out = facetValuesFor([
      col({ name: 'author_cell_type', facet: 'cell_type', values: ['AE1', 'AT1'] }),
    ])
    expect(out.cell_type).toEqual(['AE1', 'AT1'])
  })

  it('unions several non-canonical columns rather than dropping one', () => {
    const out = facetValuesFor([
      col({ name: 'condition', facet: 'disease', values: ['fresh'] }),
      col({ name: 'author_disease', facet: 'disease', values: ['TST', 'fresh'] }),
    ])
    expect(out.disease.sort()).toEqual(['TST', 'fresh'])
  })
})

describe('facetDefsFrom', () => {
  it('keeps a main filter however many values the catalogue gives it', () => {
    // Cell type is the most important filter; a large vocabulary is browsed
    // with the sidebar's search and "Show all", never hidden.
    const many = Array.from({ length: 150 }, (_, i) => `type-${i}`)
    const defs = facetDefsFrom([{ cell_type: many, tissue: ['lung'] }])
    expect(defs.map((d) => d.key)).toEqual(['tissue', 'cell_type'])
  })

  it('unions values across datasets', () => {
    const spread = Array.from({ length: 150 }, (_, i) => ({ cell_type: [`type-${i}`] }))
    expect(facetDefsFrom(spread).map((d) => d.key)).toEqual(['cell_type'])
  })

  it('orders the four main filters deliberately and unknown ones after', () => {
    const defs = facetDefsFrom([{ assay: ['x'], disease: ['x'], custom: ['x'], cell_type: ['x'], tissue: ['lung'] }])
    expect(defs.map((d) => d.key)).toEqual(['tissue', 'cell_type', 'disease', 'assay', 'custom'])
  })

  it('derives a readable label, since no manifest endpoint supplies one', () => {
    expect(labelForFacet('cell_type')).toBe('Cell type')
    expect(labelForFacet('tissue')).toBe('Tissue')
  })

  describe('with a configured filter list', () => {
    const filters = [
      { key: 'tumor_grade', label: 'Tumor grade', order: 10 },
      { key: 'tissue', label: 'Site', order: 20 },
      { key: 'assay', label: 'Assay', order: 30 },
    ]

    it('uses backend labels/order', () => {
      const defs = facetDefsFrom([{ tissue: ['lung'], tumor_grade: ['G1'], cell_type: ['x'] }], filters)
      expect(defs).toEqual([
        { key: 'tumor_grade', label: 'Tumor grade', order: 10 },
        { key: 'tissue', label: 'Site', order: 20 },
      ])
    })

    it('hides a configured filter with no values', () => {
      const defs = facetDefsFrom([{ tissue: ['lung'], assay: [] }], filters)
      expect(defs.map((d) => d.key)).toEqual(['tissue'])
    })
  })
})
