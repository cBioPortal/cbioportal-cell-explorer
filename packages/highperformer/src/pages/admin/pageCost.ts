import type { ShardIndex } from '../../utils/shardIndex'
import type { NodeMeta } from './storeNodes'

/** Pages that would read more than this ask first. */
export const PAGE_LIMIT_BYTES = 20 * 1024 * 1024

/** One array a page reads: these rows ('all' = every row) and, for a 2-D array, its first `columns` columns. */
export interface CostPart {
  path: string
  meta: NodeMeta
  rows: [number, number] | 'all'
  columns?: number
}

/** The index of one shard of an array (shard coordinates in the shard grid). */
export type GetShardIndex = (path: string, meta: NodeMeta, shardCoords: number[]) => Promise<ShardIndex>

/** Bytes per element for a v3 (`float32`) or v2 (`<f4`) dtype; strings and unknowns count 8 as an upper bound. */
function dtypeBytes(dtype: string | undefined): number {
  if (!dtype) return 8
  const v2 = /^[<>|=]([a-zA-Z])(\d*)$/.exec(dtype)
  if (v2) {
    const n = Number(v2[2] || 0)
    if (v2[1] === 'U') return 4 * Math.max(n, 1)
    return v2[1] === 'O' || n === 0 ? 8 : n
  }
  if (dtype === 'bool' || /^u?int8$/.test(dtype)) return 1
  const bits = /(\d+)$/.exec(dtype)
  return bits && [16, 32, 64].includes(Number(bits[1])) ? Number(bits[1]) / 8 : 8
}

/** The [first, end) range of chunk indexes of size `size` covering [start, end). */
function chunkRange(start: number, end: number, size: number): [number, number] {
  return end > start ? [Math.floor(start / size), Math.ceil(end / size)] : [0, 0]
}

/**
 * The compressed bytes a page reads. Sharded arrays: the covered inner chunks' sizes from their
 * shard indexes (exact). Unsharded: covered chunks × uncompressed chunk size (an upper bound).
 */
export async function pageCost(parts: CostPart[], getShardIndex: GetShardIndex): Promise<{ bytes: number; exact: boolean }> {
  let bytes = 0
  let exact = true
  for (const part of parts) {
    const { meta } = part
    const shape = meta.shape ?? []
    const chunks = meta.chunks ?? shape
    if (shape.length === 0 || chunks.length === 0) continue
    // Rows past the end read nothing
    const [r0, r1] = part.rows === 'all' ? [0, shape[0]] : [part.rows[0], Math.min(part.rows[1], shape[0])]
    const twoD = shape.length === 2
    const ncols = twoD ? Math.min(part.columns ?? shape[1], shape[1]) : 1
    if (r1 <= r0 || ncols <= 0) continue
    const inner = meta.innerChunks
    if (!inner) {
      const [a, b] = chunkRange(r0, r1, chunks[0])
      const [c, d] = twoD ? chunkRange(0, ncols, chunks[1]) : [0, 1]
      const elements = chunks.reduce((n, x) => n * x, 1)
      bytes += (b - a) * (d - c) * elements * dtypeBytes(meta.dtype)
      exact = false
      continue
    }
    // Sharded: walk the covered inner chunks, grouped by shard, and add their sizes from the shard index
    const perShard = chunks.map((c, i) => Math.round(c / inner[i]))
    const [ra, rb] = chunkRange(r0, r1, inner[0])
    const [ca, cb] = twoD ? chunkRange(0, ncols, inner[1]) : [0, 1]
    const byShard = new Map<string, { coords: number[]; linear: number[] }>()
    for (let r = ra; r < rb; r++) {
      for (let c = ca; c < cb; c++) {
        const coords = twoD ? [Math.floor(r / perShard[0]), Math.floor(c / perShard[1])] : [Math.floor(r / perShard[0])]
        const linear = twoD ? (r % perShard[0]) * perShard[1] + (c % perShard[1]) : r % perShard[0]
        const key = coords.join(',')
        if (!byShard.has(key)) byShard.set(key, { coords, linear: [] })
        byShard.get(key)!.linear.push(linear)
      }
    }
    for (const { coords, linear } of byShard.values()) {
      let index: ShardIndex
      try {
        index = await getShardIndex(part.path, meta, coords)
      } catch (e) {
        // A shard that was never written (all fill value) reads nothing; any other failure: estimate
        if (/\b404\b/.test(e instanceof Error ? e.message : String(e))) continue
        bytes += linear.length * inner.reduce((n, x) => n * x, 1) * dtypeBytes(meta.dtype)
        exact = false
        continue
      }
      for (const i of linear) bytes += Number(index.entries[i]?.nbytes ?? 0n)
    }
  }
  return { bytes, exact }
}

/** The arrays a page of `path` reads, by how it is stored. */
export function partsFor(
  path: string,
  meta: NodeMeta,
  kind: 'array' | 'categorical' | 'nullable',
  start: number,
  end: number,
  nodeMetaMap: Map<string, NodeMeta>,
  opts: { categoriesLoaded?: boolean; maxColumns?: number } = {},
): CostPart[] {
  const child = (name: string, rows: CostPart['rows']): CostPart[] => {
    const m = nodeMetaMap.get(`${path}/${name}`)
    return m ? [{ path: `${path}/${name}`, meta: m, rows }] : []
  }
  if (kind === 'categorical') return [...child('codes', [start, end]), ...(opts.categoriesLoaded ? [] : child('categories', 'all'))]
  if (kind === 'nullable') return [...child('values', [start, end]), ...child('mask', [start, end])]
  const part: CostPart = { path, meta, rows: [start, end] }
  if (meta.shape?.length === 2) part.columns = Math.min(opts.maxColumns ?? 50, meta.shape[1])
  return [part]
}
