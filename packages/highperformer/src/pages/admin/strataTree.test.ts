import { describe, expect, it } from 'vitest'
import { groupRows } from './strataTree'

// atomic axes: cell_type, donor, tissue
const axes = ['cell_type', 'donor', 'tissue']
const keys = [
  ['T', 'd1', 'lung'],
  ['T', 'd1', 'liver'],
  ['T', 'd2', 'lung'],
  ['B', 'd1', 'lung'],
  ['B', 'd2', 'liver'],
]
const nCells = [100, 5, 40, 8, 60]

describe('groupRows', () => {
  it('sums the grouping table’s rows by the chosen columns, one flat row per value, biggest first', () => {
    const rows = groupRows(axes, keys, nCells, ['donor'])
    expect(rows.map((r) => [r.values, r.cells, r.groups])).toEqual([
      [['d1'], 113, 3],
      [['d2'], 100, 2],
    ])
  })

  it('groups by a combination of columns, in the order given', () => {
    const rows = groupRows(axes, keys, nCells, ['tissue', 'cell_type'])
    expect(rows.map((r) => [r.values, r.cells])).toEqual([
      [['lung', 'T'], 140],
      [['liver', 'B'], 60],
      [['lung', 'B'], 8],
      [['liver', 'T'], 5],
    ])
  })

  it('adds a gene’s sums when given', () => {
    const gene = { sumX: [200, 0, 40, 4, 30], nnz: [90, 0, 20, 2, 15] }
    const [t] = groupRows(axes, keys, nCells, ['cell_type'], gene)
    expect([t.values, t.sumX, t.nnz]).toEqual([['T'], 240, 110])
  })
})
