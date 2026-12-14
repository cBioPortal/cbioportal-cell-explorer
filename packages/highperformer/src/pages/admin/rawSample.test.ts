import { describe, expect, it, vi } from 'vitest'
import { geneNames, loadRawSample, pickSampleCells, sampleReadSize } from './rawSample'

describe('pickSampleCells', () => {
  it('takes the first cell of each different combination, in order, up to the limit', () => {
    const type = ['T', 'T', 'B', 'T', 'B', 'NK']
    const donor = ['d1', 'd1', 'd1', 'd2', 'd1', 'd1']
    expect(pickSampleCells([type, donor], 10)).toEqual([0, 2, 3, 5])
    expect(pickSampleCells([type, donor], 2)).toEqual([0, 2])
  })
})

function fakeAdata() {
  const obs: Record<string, string[]> = {
    cell_type: ['T', 'T', 'B', 'NK'],
    donor_id: ['d1', 'd1', 'd2', 'd1'],
  }
  const expr: Record<string, number[]> = {
    ENSG_PTPRC: [1.5, 2, 0, 3],
    ENSG_COL1A2: [0, 0, 0, 0.25],
    ENSG_A: [9, 9, 9, 9],
  }
  return {
    obsColumn: vi.fn(async (name: string) => obs[name]),
    varNames: vi.fn(async () => ['ENSG_A', 'ENSG_PTPRC', 'ENSG_COL1A2']),
    varColumns: vi.fn(async () => ['feature_name']),
    varColumn: vi.fn(async () => ['AAA', 'PTPRC', 'COL1A2']),
    geneExpression: vi.fn(async (g: string) => Float32Array.from(expr[g])),
  }
}

describe('loadRawSample', () => {
  it('reads the grouping columns and up to three known marker genes for the sampled cells', async () => {
    const adata = fakeAdata()
    const s = await loadRawSample(adata as never, ['cell_type', 'donor_id'], 'feature_name')
    expect(s.cells).toEqual([0, 2, 3])
    expect(s.groups).toEqual([
      ['T', 'd1'],
      ['B', 'd2'],
      ['NK', 'd1'],
    ])
    expect(s.genes).toEqual(['PTPRC', 'COL1A2'])
    expect(s.values).toEqual([
      [1.5, 0],
      [0, 0],
      [3, 0.25],
    ])
    expect(adata.geneExpression).toHaveBeenCalledWith('ENSG_PTPRC', undefined)
  })

  it('falls back to the first genes when no marker is found', async () => {
    const adata = { ...fakeAdata(), varNames: vi.fn(async () => ['ENSG_A']) }
    const s = await loadRawSample(adata as never, ['cell_type'], null)
    expect(s.genes).toEqual(['ENSG_A'])
  })
})

describe('geneNames', () => {
  it('reads the symbols from the given column', async () => {
    const adata = fakeAdata()
    const { names, symbols } = await geneNames(adata as never, 'feature_name')
    expect(names).toEqual(['ENSG_A', 'ENSG_PTPRC', 'ENSG_COL1A2'])
    expect(symbols).toEqual(['AAA', 'PTPRC', 'COL1A2'])
    expect(adata.varColumn).toHaveBeenCalledWith('feature_name')
  })

  it('null means the var index: symbols equal ids and no column is read', async () => {
    const adata = fakeAdata()
    const { names, symbols } = await geneNames(adata as never, null)
    expect(symbols).toEqual(names)
    expect(adata.varColumn).not.toHaveBeenCalled()
  })
})

describe('sampleReadSize', () => {
  it('estimates the download: about 1 byte per cell per grouping column and 4 per gene', () => {
    expect(sampleReadSize(927205, 7)).toBe('about 18 MB')
    expect(sampleReadSize(373000, 2)).toBe('about 5 MB')
    expect(sampleReadSize(20000, 2)).toBe('under 1 MB')
  })
})
