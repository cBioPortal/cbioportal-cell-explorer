import type { CategoricalCodes } from '@cbioportal-cell-explorer/zarrstore'
import { SMALL_GROUP } from './strataTree'

/** build-strata's default `max_atomic_cardinality`. */
export const MAX_GROUPS = 50_000
/** build-strata rejects a grouping column with more missing values than this. */
export const MAX_MISSING = 0.05

export interface GroupCount {
  groups: number
  small: number
}

export interface StrataPlan {
  /** Grouping table columns (atomic axes). In shortcut-only mode, the existing grouping table's. */
  atomic: string[]
  /** Shortcut tables (coarse), each a subset of `atomic`. */
  coarse: string[][]
  addCoarseOnly: boolean
}

function tally(keyOf: (i: number) => string, n: number, weight: (i: number) => number): Map<string, number> {
  const out = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const k = keyOf(i)
    out.set(k, (out.get(k) ?? 0) + weight(i))
  }
  return out
}

const summary = (counts: Iterable<number>): GroupCount => {
  let groups = 0
  let small = 0
  for (const n of counts) {
    groups++
    if (n < SMALL_GROUP) small++
  }
  return { groups, small }
}

/**
 * Distinct value combinations across the columns (one per cell row of codes),
 * in first-seen order, with their cell counts. Code -1 (missing) is its own value.
 * Keys are strings, so many large columns never overflow.
 */
export function countGroups(columns: CategoricalCodes[]): { total: GroupCount; keys: Int32Array[]; nCells: number[] } {
  const n = columns[0]?.codes.length ?? 0
  const index = new Map<string, number>()
  const keys: Int32Array[] = []
  const nCells: number[] = []
  for (let i = 0; i < n; i++) {
    let k = ''
    for (const c of columns) k += c.codes[i] + ','
    const at = index.get(k)
    if (at !== undefined) nCells[at]++
    else {
      index.set(k, keys.length)
      keys.push(Int32Array.from(columns, (c) => c.codes[i]))
      nCells.push(1)
    }
  }
  return { total: summary(nCells), keys, nCells }
}

/** Groups for a subset of the columns (`axes` index into them), from countGroups' keys. */
export function countSubset(keys: Int32Array[], nCells: ArrayLike<number>, axes: number[]): GroupCount {
  return summary(tally((i) => axes.map((a) => keys[i][a]).join(','), keys.length, (i) => nCells[i]).values())
}

/** Groups for a subset of the grouping table's columns, from its stratum labels. */
export function countLabelSubset(stratumKeys: string[][], nCells: ArrayLike<number>, axes: number[]): GroupCount {
  return summary(tally((i) => JSON.stringify(axes.map((a) => stratumKeys[i][a])), stratumKeys.length, (i) => nCells[i]).values())
}

/** Share of cells with no value (code -1). */
export function missingShare(c: CategoricalCodes): number {
  if (c.codes.length === 0) return 0
  let missing = 0
  for (let i = 0; i < c.codes.length; i++) if (c.codes[i] < 0) missing++
  return missing / c.codes.length
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

/** Whole percent, with one decimal near the 5% limit so 5.4% never reads as 5%. */
const percent = (share: number) => (share * 100 < 10 ? (Math.round(share * 1000) / 10).toString() : Math.round(share * 100).toString())

/** Why build-strata would refuse the plan, in the order an admin fixes them. */
export function planProblems(
  plan: StrataPlan,
  opts: { groups: number | null; missing: Record<string, number>; existingCoarse: string[][] },
): string[] {
  const out: string[] = []
  if (!plan.addCoarseOnly && plan.atomic.length === 0) out.push('Pick at least one grouping column.')
  if (plan.addCoarseOnly && plan.coarse.length === 0) out.push('Pick at least one shortcut table.')
  if (!plan.addCoarseOnly) {
    for (const c of plan.atomic) {
      const share = opts.missing[c] ?? 0
      if (share > MAX_MISSING) out.push(`${c}: ${percent(share)}% of cells have no value (build-strata allows 5%).`)
    }
    if (opts.groups != null && opts.groups > MAX_GROUPS) {
      out.push(`${opts.groups.toLocaleString('en-US')} groups is over the 50,000 limit. Drop a fine-grained column.`)
    }
  }
  plan.coarse.forEach((t, i) => {
    const name = t.join(', ')
    if (t.some((c) => !plan.atomic.includes(c))) out.push(`Shortcut table ${name} uses a column that isn't in the grouping table.`)
    else if (opts.existingCoarse.some((e) => sameSet(e, t))) out.push(`Shortcut table ${name} already exists.`)
    else if (plan.coarse.slice(0, i).some((e) => sameSet(e, t))) out.push(`Shortcut table ${name} is listed twice.`)
  })
  return out
}

/** A strata table on disk, uncompressed: sum, sum of squares (float32) and non-zero count (int32) per group per gene. */
export const tableBytes = (groups: number, nVars: number): number => 12 * groups * nVars

/** Bytes per cell build-strata holds while it reads the raw data: a 30-gene batch and its squares and non-zero mask (~400), plus the cell-to-group mapping (8 per grouping column). */
const PER_CELL = 400
const PER_CELL_PER_AXIS = 8

/**
 * Rough peak memory of a build: the grouping table plus the largest shortcut
 * table (they are derived one at a time), plus the per-cell working set while
 * the raw data is read. A shortcut-only build reads no cells.
 */
export function buildMemoryBytes(p: { atomic: number; coarse: number[]; nVars: number; nObs: number; nAxes: number; addCoarseOnly: boolean }): number {
  const tables = 12 * p.nVars * (p.atomic + Math.max(0, ...p.coarse))
  return p.addCoarseOnly ? tables : tables + (PER_CELL + PER_CELL_PER_AXIS * p.nAxes) * p.nObs
}

/** `<path without .zarr>-strata.zarr`. */
export function defaultStrataPath(path: string): string {
  return `${path.replace(/\/+$/, '').replace(/\.zarr$/, '')}-strata.zarr`
}

/** The `build-strata --config` file. */
export function strataYaml(plan: StrataPlan): string {
  // Names are JSON-quoted (valid YAML) so '%mito', 'a: b' or 'true' stay strings.
  const q = (c: string) => JSON.stringify(c)
  // An empty `coarse:` would read as null, which build-strata rejects.
  const coarse = plan.coarse.length ? ['coarse:', ...plan.coarse.map((t) => `  - [${t.map(q).join(', ')}]`)] : ['coarse: []']
  if (plan.addCoarseOnly) return ['add_coarse_only: true', ...coarse, ''].join('\n')
  return ['atomic_axes:', ...plan.atomic.map((c) => `  - ${q(c)}`), ...coarse, `max_atomic_cardinality: ${MAX_GROUPS}`, ''].join('\n')
}

/** Copy the store, build strata into the copy, upload it to the new path. */
export function buildScript({ plan, sourceUrl, destUrl }: { plan: StrataPlan; sourceUrl: string; destUrl: string }): string {
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `SOURCE="${sourceUrl}"`,
    `DEST="${destUrl}"`,
    '',
    "cat > strata.yaml <<'YAML'",
    strataYaml(plan) + 'YAML',
    '',
    'aws s3 sync "$SOURCE" ./store.zarr',
    'cell2zarr build-strata ./store.zarr --config strata.yaml',
    'aws s3 sync ./store.zarr "$DEST"',
    '',
  ].join('\n')
}

/** The nf-cell2zarr Cirro form's strata values. */
export function cirroValues(plan: StrataPlan): { atomic_axes: string; coarse: string; max_atomic_cardinality: number } {
  return {
    atomic_axes: plan.atomic.join(','),
    coarse: plan.coarse.map((t) => t.join(',')).join(';'),
    max_atomic_cardinality: MAX_GROUPS,
  }
}
