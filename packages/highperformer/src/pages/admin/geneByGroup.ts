import type { AnnDataStore } from '@cbioportal-cell-explorer/zarrstore'
import { readSize } from './rawSample'
import type { GeneSums } from './tabs/StrataExplorer'

type GeneStore = Pick<AnnDataStore, 'obsColumn' | 'varNames' | 'geneExpression'>

const SEP = '\u0000'

/**
 * One gene's sum and expressing-cell count per combination of `axes`, read
 * from the raw data: the gene's column plus the grouping columns, about
 * (grouping columns + 4) bytes per cell. The grouping table holds every gene
 * for a few rows per chunk, so reading one gene from it means downloading
 * all of it; the raw gene column is far smaller.
 */
export async function loadGeneByGroup(
  adata: GeneStore,
  axes: string[],
  geneIndex: number,
  label: string,
  signal?: AbortSignal,
): Promise<GeneSums> {
  const names = await adata.varNames()
  const [columns, values] = await Promise.all([
    Promise.all(axes.map((a) => adata.obsColumn(a, signal))) as Promise<ArrayLike<unknown>[]>,
    adata.geneExpression(String(names[geneIndex]), signal) as Promise<ArrayLike<number>>,
  ])
  const index = new Map<string, number>()
  const stratumKeys: string[][] = []
  const sumX: number[] = []
  const nnz: number[] = []
  for (let i = 0; i < values.length; i++) {
    const key = columns.map((c) => String(c[i]))
    const k = key.join(SEP)
    let j = index.get(k)
    if (j == null) {
      j = stratumKeys.length
      index.set(k, j)
      stratumKeys.push(key)
      sumX.push(0)
      nnz.push(0)
    }
    const v = Number(values[i])
    sumX[j] += v
    if (v > 0) nnz[j] += 1
  }
  return { label, stratumKeys, sumX, nnz }
}

/** Rough download for one gene lookup. */
export const geneReadSize = (nObs: number, nAxes: number) => readSize(nObs, nAxes, 1)
