import { describe, expect, it } from 'vitest'
import { valueKind } from './storeValueKind'
import type { NodeMeta } from './storeNodes'

const arr = (shape: number[]): NodeMeta => ({ type: 'array', metadata: {}, shape, chunks: shape, dtype: 'float32' })
const grp: NodeMeta = { type: 'group', metadata: {} }

describe('valueKind', () => {
  it('treats X as expression', () => expect(valueKind('X', arr([10, 5]), {}, [])).toBe('expression'))
  it('treats arrays under X/ as expression', () => expect(valueKind('X/data', arr([40]), {}, [])).toBe('expression'))
  it('treats layers as expression', () => expect(valueKind('layers/counts', arr([10, 5]), {}, [])).toBe('expression'))
  it('treats csr and csc groups as sparse', () => {
    expect(valueKind('obsm/sp', grp, { 'encoding-type': 'csr_matrix' }, ['data', 'indices', 'indptr'])).toBe('sparse')
    expect(valueKind('varm/sp', grp, { 'encoding-type': 'csc_matrix' }, [])).toBe('sparse')
  })
  it('treats obsp and varp as sparse', () => {
    expect(valueKind('obsp/distances/data', arr([40]), {}, [])).toBe('sparse')
    expect(valueKind('varp/x', grp, {}, [])).toBe('sparse')
  })
  it('reads a categorical group as rows', () =>
    expect(valueKind('obs/cell_type', grp, { 'encoding-type': 'categorical' }, ['codes', 'categories'])).toBe('rows'))
  it('reads a codes+categories group without encoding-type as rows', () =>
    expect(valueKind('obs/cell_type', grp, {}, ['codes', 'categories'])).toBe('rows'))
  it('reads nullable groups as rows', () => {
    expect(valueKind('obs/n', grp, { 'encoding-type': 'nullable-integer' }, ['values', 'mask'])).toBe('rows')
    expect(valueKind('obs/s', grp, { 'encoding-type': 'nullable-string-array' }, ['values', 'mask'])).toBe('rows')
  })
  it('leaves other groups as groups', () => {
    expect(valueKind('obs', grp, { 'encoding-type': 'dataframe' }, ['_index', 'n'])).toBe('group')
    expect(valueKind('uns/neighbors', grp, { 'encoding-type': 'dict' }, ['params'])).toBe('group')
  })
  it('reads a 0-d array as a scalar', () => expect(valueKind('uns/version', arr([]), {}, [])).toBe('scalar'))
  it('reads other arrays as rows', () => {
    expect(valueKind('obs/n_genes', arr([100]), {}, [])).toBe('rows')
    expect(valueKind('obsm/X_umap', arr([100, 2]), {}, [])).toBe('rows')
  })
})
