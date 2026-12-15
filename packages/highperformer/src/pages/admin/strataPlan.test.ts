import { describe, expect, it } from 'vitest'
import {
  buildMemoryBytes, buildScript, cirroValues, countGroups, countLabelSubset, countSubset, defaultStrataPath,
  missingShare, planProblems, strataYaml, tableBytes, type StrataPlan,
} from './strataPlan'

const col = (codes: number[], categories = ['a', 'b', 'c']) => ({ codes: Int32Array.from(codes), categories })
const plan = (o: Partial<StrataPlan> = {}): StrataPlan => ({ atomic: ['cell_type', 'donor'], coarse: [['cell_type']], addCoarseOnly: false, ...o })
const none = { groups: 10, missing: {}, existingCoarse: [] as string[][] }

describe('countGroups', () => {
  it('counts distinct combinations and small groups', () => {
    const r = countGroups([col([0, 0, 1, 1, 1]), col([0, 0, 0, 1, 1])])
    expect(r.total).toEqual({ groups: 3, small: 3 })
    expect(r.nCells).toEqual([2, 1, 2])
  })

  it('a missing value is its own group', () => {
    const c = col([0, -1, -1])
    expect(countGroups([c]).total.groups).toBe(2)
    expect(missingShare(c)).toBeCloseTo(2 / 3)
  })

  it('subset counts come from the keys without re-reading', () => {
    const r = countGroups([col([0, 0, 1, 1, 1]), col([0, 0, 0, 1, 1])])
    expect(countSubset(r.keys, r.nCells, [0])).toEqual({ groups: 2, small: 2 })
  })

  it('many columns with many categories do not collide', () => {
    const big = (k: number) => col(Array.from({ length: 10 }, (_, i) => (i * 7919 * k) % 100_000))
    expect(countGroups([big(1), big(3), big(7), big(11)]).total.groups).toBe(10)
  })

  it('small groups use the 10-cell threshold', () => {
    const codes = [...Array(10).fill(0), ...Array(9).fill(1)]
    expect(countGroups([col(codes)]).total).toEqual({ groups: 2, small: 1 })
  })
})

describe('countLabelSubset', () => {
  it('label subsets count shortcut tables from the grouping table', () => {
    expect(countLabelSubset([['T', 'lung'], ['T', 'liver'], ['B', 'lung']], [5, 20, 3], [0])).toEqual({ groups: 2, small: 1 })
  })
})

describe('planProblems', () => {
  it('needs a grouping column', () => {
    expect(planProblems(plan({ atomic: [], coarse: [] }), none)).toEqual(['Pick at least one grouping column.'])
  })
  it('too many missing values', () => {
    expect(planProblems(plan(), { ...none, missing: { donor: 0.2 } })).toEqual(['donor: 20% of cells have no value (build-strata allows 5%).'])
  })
  it('too many groups', () => {
    expect(planProblems(plan(), { ...none, groups: 60_000 })).toEqual(['60,000 groups is over the 50,000 limit. Drop a fine-grained column.'])
  })
  it('a shortcut table outside the grouping table', () => {
    expect(planProblems(plan({ coarse: [['tissue', 'cell_type']] }), none)).toEqual([
      "Shortcut table tissue, cell_type uses a column that isn't in the grouping table.",
    ])
  })
  it('a shortcut table that already exists', () => {
    expect(planProblems(plan({ addCoarseOnly: true, coarse: [['donor', 'cell_type']] }), { ...none, existingCoarse: [['cell_type', 'donor']] })).toEqual([
      'Shortcut table donor, cell_type already exists.',
    ])
  })
  it('shortcut-only needs a shortcut table', () => {
    expect(planProblems(plan({ addCoarseOnly: true, coarse: [] }), none)).toEqual(['Pick at least one shortcut table.'])
  })
  it('the same shortcut table twice', () => {
    expect(planProblems(plan({ coarse: [['cell_type', 'donor'], ['donor', 'cell_type']] }), none)).toEqual([
      'Shortcut table donor, cell_type is listed twice.',
    ])
  })
  it('a share just over 5% is not rounded down to 5%', () => {
    expect(planProblems(plan(), { ...none, missing: { donor: 0.054 } })).toEqual(['donor: 5.4% of cells have no value (build-strata allows 5%).'])
  })
  it('a good plan has no problems', () => {
    expect(planProblems(plan(), none)).toEqual([])
  })
})

describe('sizes', () => {
  it('a table is 12 bytes per group per gene', () => {
    expect(tableBytes(100, 2000)).toBe(2_400_000)
  })
  it('build memory: the grouping table, the largest shortcut table, and the per-cell working set', () => {
    expect(buildMemoryBytes({ atomic: 100, coarse: [10, 40], nVars: 2000, nObs: 1000, nAxes: 2, addCoarseOnly: false })).toBe(
      12 * 2000 * 140 + (400 + 8 * 2) * 1000,
    )
  })
  it('a shortcut-only build reads no cells', () => {
    expect(buildMemoryBytes({ atomic: 100, coarse: [10], nVars: 2000, nObs: 1000, nAxes: 2, addCoarseOnly: true })).toBe(12 * 2000 * 110)
  })
})

describe('exports', () => {
  it('default path', () => {
    expect(defaultStrataPath('a/b.zarr')).toBe('a/b-strata.zarr')
    expect(defaultStrataPath('a/b.zarr/')).toBe('a/b-strata.zarr')
    expect(defaultStrataPath('a/b')).toBe('a/b-strata.zarr')
  })

  it('strata.yaml', () => {
    expect(strataYaml(plan())).toBe(
      'atomic_axes:\n  - "cell_type"\n  - "donor"\ncoarse:\n  - ["cell_type"]\nmax_atomic_cardinality: 50000\n',
    )
    expect(strataYaml(plan({ addCoarseOnly: true, coarse: [['cell_type', 'donor']] }))).toBe(
      'add_coarse_only: true\ncoarse:\n  - ["cell_type", "donor"]\n',
    )
  })

  it('no shortcut tables is an empty list, not null', () => {
    expect(strataYaml(plan({ coarse: [] }))).toContain('coarse: []\n')
  })

  it('column names are quoted, so YAML-special names stay strings', () => {
    expect(strataYaml(plan({ atomic: ['%mito', 'sample: id', 'true'], coarse: [] }))).toContain('  - "%mito"\n  - "sample: id"\n  - "true"\n')
  })

  it('cirro values', () => {
    expect(cirroValues(plan())).toEqual({ atomic_axes: 'cell_type,donor', coarse: 'cell_type', max_atomic_cardinality: 50000 })
    expect(cirroValues(plan({ coarse: [['cell_type'], ['cell_type', 'donor']] })).coarse).toBe('cell_type;cell_type,donor')
  })

  it('build script', () => {
    const s = buildScript({ plan: plan(), sourceUrl: 's3://<bucket>/a/b.zarr', destUrl: 's3://<bucket>/a/b-strata.zarr' })
    const lines = s.split('\n')
    expect(lines).toContain('SOURCE="s3://<bucket>/a/b.zarr"')
    expect(lines).toContain('DEST="s3://<bucket>/a/b-strata.zarr"')
    const order = ['aws s3 sync "$SOURCE" ./store.zarr', 'cell2zarr build-strata ./store.zarr --config strata.yaml', 'aws s3 sync ./store.zarr "$DEST"'].map((l) =>
      lines.indexOf(l),
    )
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(s).toContain(strataYaml(plan()))
  })
})
