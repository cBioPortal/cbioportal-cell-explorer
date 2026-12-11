import { describe, expect, it, vi } from 'vitest'
import { geneReadSize, loadGeneByGroup } from './geneByGroup'

function fakeAdata() {
  return {
    obsColumn: vi.fn(async (name: string) =>
      ({
        ct: ['T', 'B', 'T', 'B', 'T'],
        donor: ['d1', 'd1', 'd2', 'd1', 'd1'],
      })[name]!,
    ),
    varNames: vi.fn(async () => ['G0', 'MYCN_ID']),
    geneExpression: vi.fn(async () => Float32Array.from([2, 0, 1, 3, 0])),
  }
}

describe('loadGeneByGroup', () => {
  it('sums one gene from the raw data into the grouping table’s combinations', async () => {
    const adata = fakeAdata()
    const g = await loadGeneByGroup(adata as never, ['ct', 'donor'], 1, 'MYCN')
    expect(adata.geneExpression).toHaveBeenCalledWith('MYCN_ID', undefined)
    const at = (k: string[]) => g.stratumKeys.findIndex((x) => x.join('|') === k.join('|'))
    expect(g.label).toBe('MYCN')
    // T·d1: cells 0 and 4 → 2 + 0, one expressing. B·d1: cells 1 and 3 → 0 + 3. T·d2: cell 2 → 1.
    expect([g.sumX[at(['T', 'd1'])], g.nnz[at(['T', 'd1'])]]).toEqual([2, 1])
    expect([g.sumX[at(['B', 'd1'])], g.nnz[at(['B', 'd1'])]]).toEqual([3, 1])
    expect([g.sumX[at(['T', 'd2'])], g.nnz[at(['T', 'd2'])]]).toEqual([1, 1])
    expect(g.stratumKeys).toHaveLength(3)
  })
})

describe('geneReadSize', () => {
  it('estimates 1 byte per cell per grouping column plus 4 for the gene', () => {
    expect(geneReadSize(927205, 7)).toBe('about 10 MB')
    expect(geneReadSize(20000, 2)).toBe('under 1 MB')
  })
})
