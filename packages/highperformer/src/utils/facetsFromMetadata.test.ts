import { describe, it, expect } from 'vitest'
import {
  facetDefsFrom,
  labelForFacet,
} from './facetsFromMetadata'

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
