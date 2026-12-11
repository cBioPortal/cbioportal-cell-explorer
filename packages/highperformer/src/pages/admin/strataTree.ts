/** Groups under this many cells are flagged: their averages are unreliable. */
export const SMALL_GROUP = 10

export interface StrataNode {
  /** Unique path key, e.g. "T\u0000d1". */
  key: string
  axis: string
  label: string
  cells: number
  /** Number of grouping-table rows (leaf groups) under this node. */
  groups: number
  /** How many of those leaf groups have fewer than SMALL_GROUP cells. */
  small: number
  children?: StrataNode[]
}

/** The build order with `first` moved to the front. */
export function orderAxes(axes: string[], first: string): string[] {
  return [first, ...axes.filter((a) => a !== first)]
}

const SEP = '\u0000'

/**
 * Nest the grouping (atomic) table's rows by `order`, summing cell counts.
 * Each level is sorted by cells, biggest first. Leaves have no `children`.
 */
export function buildStrataTree(axes: string[], keys: string[][], nCells: ArrayLike<number>, order: string[]): StrataNode[] {
  const cols = order.map((a) => axes.indexOf(a))
  type Mutable = Omit<StrataNode, 'children'> & { kids: Map<string, Mutable> }
  const root = new Map<string, Mutable>()

  keys.forEach((row, i) => {
    const cells = nCells[i]
    const small = cells < SMALL_GROUP ? 1 : 0
    let level = root
    let path = ''
    cols.forEach((col, depth) => {
      const label = row[col]
      path = depth === 0 ? label : `${path}${SEP}${label}`
      let node = level.get(label)
      if (!node) {
        node = { key: path, axis: order[depth], label, cells: 0, groups: 0, small: 0, kids: new Map() }
        level.set(label, node)
      }
      node.cells += cells
      node.groups += 1
      node.small += small
      level = node.kids
    })
  })

  const finish = (level: Map<string, Mutable>): StrataNode[] =>
    [...level.values()]
      .sort((a, b) => b.cells - a.cells || a.label.localeCompare(b.label))
      .map(({ kids, ...rest }) => (kids.size ? { ...rest, children: finish(kids) } : rest))

  return finish(root)
}
