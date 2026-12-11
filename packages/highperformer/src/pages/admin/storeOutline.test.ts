import { describe, expect, it } from 'vitest'
import { parseConsolidated } from './storeNodes'
import { outlineStore } from './storeOutline'

const arr = (shape: number[], data_type: string, chunk: number[], attributes: Record<string, unknown> = {}) => ({
  node_type: 'array', shape, data_type, attributes,
  chunk_grid: { configuration: { chunk_shape: chunk } },
})
const group = (attributes: Record<string, unknown> = {}) => ({ node_type: 'group', attributes })

// A small store laid out the way AnnData writes it.
const metadata = {
  X: {
    ...arr([100, 50], 'float16', [100, 10]),
    codecs: [{ name: 'sharding_indexed', configuration: { chunk_shape: [100, 1] } }],
  },
  obs: group({ 'encoding-type': 'dataframe', _index: 'cell_id', 'column-order': ['cell_type', 'percent.mt'] }),
  'obs/cell_id': arr([100], 'string', [100], { 'encoding-type': 'string-array' }),
  'obs/cell_type': group({ 'encoding-type': 'categorical', ordered: false }),
  'obs/cell_type/codes': arr([100], 'int8', [100]),
  'obs/cell_type/categories': arr([12], 'string', [12], { 'encoding-type': 'string-array' }),
  'obs/percent.mt': arr([100], 'float32', [100]),
  obsm: group({ 'encoding-type': 'dict' }),
  'obsm/X_umap': arr([100, 2], 'float32', [100, 2]),
  uns: group({ 'encoding-type': 'dict' }),
  'uns/neighbors': group({ 'encoding-type': 'dict' }),
  'uns/neighbors/params': group({ 'encoding-type': 'dict' }),
  'uns/neighbors/params/n_pcs': arr([], 'int64', []),
  layers: group({ 'encoding-type': 'dict' }),
  'layers/counts': group({ 'encoding-type': 'csr_matrix', shape: [100, 50] }),
  'layers/counts/data': arr([900], 'float32', [900]),
  'layers/counts/indices': arr([900], 'int32', [900]),
  'layers/counts/indptr': arr([101], 'int64', [101]),
}

const outline = () => outlineStore(parseConsolidated(metadata, 3))
const section = (key: string) => outline().find((s) => s.key === key)!

describe('outlineStore', () => {
  it('lists AnnData sections in AnnData order', () => {
    expect(outline().map((s) => s.key)).toEqual(['X', 'layers', 'obs', 'obsm', 'uns'])
  })

  it('shows X as one row with its chunking', () => {
    expect(section('X').summary).toBe('float16 · 100 × 50')
    expect(section('X').entries).toEqual([
      expect.objectContaining({
        name: 'X', kind: 'numeric', dtype: 'float16', shape: [100, 50], chunks: [100, 10], innerChunks: [100, 1], detailPath: 'X',
      }),
    ])
  })

  it('makes each categorical one row, opened at its codes', () => {
    const ct = section('obs').entries.find((e) => e.name === 'cell_type')!
    expect(ct).toMatchObject({
      kind: 'categorical · 12 categories',
      dtype: 'int8',
      shape: [100],
      detailPath: 'obs/cell_type/codes',
      parts: ['obs/cell_type/codes', 'obs/cell_type/categories'],
    })
    expect(section('obs').entries.map((e) => e.name)).not.toContain('cell_type/codes')
  })

  it('counts dataframe columns without the index, and puts the index first', () => {
    const obs = section('obs')
    expect(obs.summary).toBe('2 columns')
    expect(obs.rows).toBe(100)
    expect(obs.entries.map((e) => [e.name, e.kind, !!e.isIndex])).toEqual([
      ['cell_id', 'text', true],
      ['cell_type', 'categorical · 12 categories', false],
      ['percent.mt', 'numeric', false],
    ])
  })

  it('flattens nested groups into slash-separated names', () => {
    expect(section('uns').entries).toEqual([expect.objectContaining({ name: 'neighbors/params/n_pcs', kind: 'scalar' })])
    expect(section('uns').summary).toBe('1 entry')
  })

  it('makes a sparse matrix one row with its full shape', () => {
    expect(section('layers').entries).toEqual([
      expect.objectContaining({ name: 'counts', kind: 'sparse (CSR)', shape: [100, 50], dtype: 'float32', detailPath: 'layers/counts/data' }),
    ])
  })
})
