import { describe, expect, it } from 'vitest'
import type { AtomicStrataTable } from '@cbioportal-cell-explorer/zarrstore'
import { rollUp } from './strataRollup'

const table = {
  kind: 'atomic',
  axes: ['cell_type', 'donor'],
  stratumKeys: [['B', 'd1'], ['B', 'd2'], ['T', 'd1'], ['T', 'd2']],
  geneIndices: [3],
  sumX: new Float32Array([10, 20, 6, 0]),
  sumXX: new Float32Array(4),
  nnz: new Int32Array([5, 10, 3, 0]),
  nCells: new Int32Array([10, 10, 6, 0]),
  schemaVersion: '1.0',
} as unknown as AtomicStrataTable

describe('rollUp', () => {
  it('rolls up to a subset of axes', () => {
    const rows = rollUp(table, ['cell_type'])
    expect(rows).toEqual([
      { key: ['B'], nCells: 20, mean: 1.5, fracExpressing: 0.75 },
      { key: ['T'], nCells: 6, mean: 1, fracExpressing: 0.5 },
    ])
  })
  it('gives mean 0 for a 0-cell group', () => {
    const rows = rollUp(table, ['cell_type', 'donor'])
    const empty = rows.find((r) => r.key.join() === 'T,d2')!
    expect(empty).toEqual({ key: ['T', 'd2'], nCells: 0, mean: 0, fracExpressing: 0 })
    expect(rows[rows.length - 1]).toBe(empty)
  })
})
