import type { AtomicStrataTable } from '@cbioportal-cell-explorer/zarrstore'

export interface RolledRow {
  key: string[]
  nCells: number
  mean: number
  fracExpressing: number
}

/** Roll a single-gene atomic table up to a subset of its axes. */
export function rollUp(table: AtomicStrataTable, axes: string[]): RolledRow[] {
  const cols = axes.map((a) => table.axes.indexOf(a))
  const groups = new Map<string, { key: string[]; sumX: number; nnz: number; nCells: number }>()
  table.stratumKeys.forEach((row, i) => {
    const key = cols.map((c) => row[c])
    const id = JSON.stringify(key)
    let g = groups.get(id)
    if (!g) {
      g = { key, sumX: 0, nnz: 0, nCells: 0 }
      groups.set(id, g)
    }
    g.sumX += table.sumX[i]
    g.nnz += table.nnz[i]
    g.nCells += table.nCells[i]
  })
  return [...groups.values()]
    .map((g) => ({
      key: g.key,
      nCells: g.nCells,
      mean: g.nCells > 0 ? g.sumX / g.nCells : 0,
      fracExpressing: g.nCells > 0 ? g.nnz / g.nCells : 0,
    }))
    .sort((a, b) => b.nCells - a.nCells)
}
