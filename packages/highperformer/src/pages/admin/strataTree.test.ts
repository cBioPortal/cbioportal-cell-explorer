import { describe, expect, it } from 'vitest'
import { buildStrataTree, orderAxes } from './strataTree'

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

describe('buildStrataTree', () => {
  it('nests groups by the axis order, biggest first, with totals', () => {
    const tree = buildStrataTree(axes, keys, nCells, axes)
    expect(tree.map((n) => [n.label, n.cells, n.groups, n.small])).toEqual([
      ['T', 145, 3, 1],
      ['B', 68, 2, 1],
    ])
    const t = tree[0]
    expect(t.children!.map((n) => [n.label, n.cells])).toEqual([
      ['d1', 105],
      ['d2', 40],
    ])
    expect(t.children![0].children!.map((n) => [n.label, n.cells, n.children])).toEqual([
      ['lung', 100, undefined],
      ['liver', 5, undefined],
    ])
  })

  it('follows a different column order', () => {
    const tree = buildStrataTree(axes, keys, nCells, ['donor', 'cell_type', 'tissue'])
    expect(tree.map((n) => [n.label, n.cells])).toEqual([
      ['d1', 113],
      ['d2', 100],
    ])
    expect(tree[0].axis).toBe('donor')
    expect(tree[0].children![0].axis).toBe('cell_type')
  })

  it('gives every node a unique key built from its path', () => {
    const tree = buildStrataTree(axes, keys, nCells, axes)
    const all: string[] = []
    const walk = (ns: typeof tree) => ns.forEach((n) => { all.push(n.key); if (n.children) walk(n.children) })
    walk(tree)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('orderAxes', () => {
  it('puts the chosen column first and keeps the rest in build order', () => {
    expect(orderAxes(axes, 'tissue')).toEqual(['tissue', 'cell_type', 'donor'])
    expect(orderAxes(axes, 'cell_type')).toEqual(axes)
  })
})
