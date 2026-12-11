/** Groups under this many cells are flagged: their averages are unreliable. */
export const SMALL_GROUP = 10

/** One gene's per-row totals, aligned with the grouping table's keys. */
export interface LeafGene {
  sumX: ArrayLike<number>
  nnz: ArrayLike<number>
}

const SEP = '\u0000'

export interface GroupRow {
  /** Unique key built from the values. */
  key: string
  /** One value per chosen column, in the order given. */
  values: string[]
  cells: number
  /** Grouping-table rows summed into this one. */
  groups: number
  sumX?: number
  nnz?: number
}

/**
 * Sum the grouping table's rows by `columns` (one or more of its axes): one
 * flat row per value or combination, biggest first. The same numbers a
 * shortcut table on those columns holds.
 */
export function groupRows(
  axes: string[],
  keys: string[][],
  nCells: ArrayLike<number>,
  columns: string[],
  gene?: LeafGene,
): GroupRow[] {
  const cols = columns.map((c) => axes.indexOf(c))
  const out = new Map<string, GroupRow>()
  keys.forEach((row, i) => {
    const values = cols.map((c) => row[c])
    const key = values.join(SEP)
    let g = out.get(key)
    if (!g) {
      g = { key, values, cells: 0, groups: 0, ...(gene ? { sumX: 0, nnz: 0 } : {}) }
      out.set(key, g)
    }
    const cells = nCells[i]
    g.cells += cells
    g.groups += 1
    if (gene) {
      g.sumX! += gene.sumX[i]
      g.nnz! += gene.nnz[i]
    }
  })
  return [...out.values()].sort((a, b) => b.cells - a.cells || a.key.localeCompare(b.key))
}
