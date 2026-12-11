import { GENE_SYMBOL_COLUMNS, type AnnDataStore } from '@cbioportal-cell-explorer/zarrstore'

/** Well-known markers across lineages (immune, epithelial, stromal, endothelial, neural, …); the first 3 present are shown. */
export const SAMPLE_MARKERS = ['PTPRC', 'EPCAM', 'COL1A2', 'PECAM1', 'PHOX2B', 'CD3E', 'MS4A1', 'CD14', 'KRT19', 'HBB']
export const SAMPLE_CELLS = 10
const SAMPLE_GENES = 3

/** A handful of real cells from the raw data, for the strata explainer. */
export interface RawSample {
  /** Cell positions (0-based) in the dataset. */
  cells: number[]
  /** Each sampled cell's value in every grouping column. */
  groups: string[][]
  /** Gene labels shown. */
  genes: string[]
  /** values[cell][gene] */
  values: number[][]
}

/** The first cell of each different combination of `columns`, in dataset order, up to `limit` cells. */
export function pickSampleCells(columns: ArrayLike<unknown>[], limit: number): number[] {
  const seen = new Set<string>()
  const picked: number[] = []
  const n = columns[0]?.length ?? 0
  for (let i = 0; i < n && picked.length < limit; i++) {
    const key = columns.map((c) => String(c[i])).join('\u0000')
    if (!seen.has(key)) {
      seen.add(key)
      picked.push(i)
    }
  }
  return picked
}

type SampleStore = Pick<AnnDataStore, 'obsColumn' | 'varNames' | 'varColumns' | 'varColumn' | 'geneExpression'>

/**
 * Every gene's ID (var index) and display symbol, from the same symbol
 * columns the viewer looks for (exact name first, then ignoring case);
 * symbols fall back to the IDs.
 */
export async function geneNames(
  adata: Pick<AnnDataStore, 'varNames' | 'varColumns' | 'varColumn'>,
): Promise<{ names: string[]; symbols: string[] }> {
  const names = (await adata.varNames()).map(String)
  const cols = await adata.varColumns()
  const symbolCol =
    GENE_SYMBOL_COLUMNS.find((c) => cols.includes(c)) ??
    cols.find((c) => GENE_SYMBOL_COLUMNS.some((g) => g.toLowerCase() === c.toLowerCase()))
  const symbols = symbolCol ? Array.from((await adata.varColumn(symbolCol)) as ArrayLike<unknown>, String) : names
  return { names, symbols }
}

/** Up to SAMPLE_GENES genes as [var name, label]: known markers first, else the first genes. */
async function pickGenes(adata: SampleStore): Promise<[string, string][]> {
  const { names, symbols } = await geneNames(adata)
  const index = new Map<string, number>()
  symbols.forEach((s, i) => index.has(s) || index.set(s, i))
  const found = SAMPLE_MARKERS.filter((m) => index.has(m))
    .slice(0, SAMPLE_GENES)
    .map((m): [string, string] => [names[index.get(m)!], m])
  return found.length ? found : names.slice(0, SAMPLE_GENES).map((n, i): [string, string] => [n, symbols[i]])
}

/**
 * Read the grouping columns and a few genes, then keep SAMPLE_CELLS cells from
 * different combinations. The store reads whole columns, so this costs about
 * (grouping columns + genes) full-length columns.
 */
export async function loadRawSample(adata: SampleStore, axes: string[], signal?: AbortSignal): Promise<RawSample> {
  const columns = (await Promise.all(axes.map((a) => adata.obsColumn(a, signal)))) as ArrayLike<unknown>[]
  const cells = pickSampleCells(columns, SAMPLE_CELLS)
  const genes = await pickGenes(adata)
  const expr = (await Promise.all(genes.map(([name]) => adata.geneExpression(name, signal)))) as ArrayLike<unknown>[]
  return {
    cells,
    groups: cells.map((i) => columns.map((c) => String(c[i]))),
    genes: genes.map(([, label]) => label),
    values: cells.map((i) => expr.map((e) => Number(e[i]))),
  }
}

/**
 * Rough download size of loadRawSample: the store reads whole columns, about
 * 1 byte per cell for each grouping column's codes and 4 per cell per gene.
 */
export function sampleReadSize(nObs: number, nAxes: number): string {
  return readSize(nObs, nAxes, SAMPLE_GENES)
}

/** Rough download for reading `nAxes` grouping columns and `nGenes` genes for every cell. */
export function readSize(nObs: number, nAxes: number, nGenes: number): string {
  const mb = ((nAxes + nGenes * 4) * nObs) / 1e6
  return mb < 1 ? 'under 1 MB' : `about ${Math.round(mb).toLocaleString()} MB`
}
