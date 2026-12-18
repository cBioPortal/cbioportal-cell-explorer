import { describe, expect, it, vi } from 'vitest'
import { PAGE_LIMIT_BYTES, pageCost, partsFor, type GetShardIndex } from './pageCost'
import type { NodeMeta } from './storeNodes'
import type { ShardIndex } from '../../utils/shardIndex'

/** A shard index whose inner chunk i has nbytes `size(i)`. */
const index = (n: number, size: (i: number) => number): ShardIndex => ({
  shardSize: 0,
  entries: Array.from({ length: n }, (_, i) => ({ index: i, offset: 0n, nbytes: BigInt(size(i)) })),
})

describe('pageCost', () => {
  const sharded: NodeMeta = { type: 'array', metadata: {}, shape: [1000], chunks: [500], innerChunks: [100], dtype: 'float32' }

  it('is 20 MB', () => expect(PAGE_LIMIT_BYTES).toBe(20 * 1024 * 1024))

  it('sums only the inner chunks a page covers', async () => {
    const get = vi.fn<GetShardIndex>(async () => index(5, (i) => (i + 1) * 10))
    const cost = await pageCost([{ path: 'obs/n', meta: sharded, rows: [150, 250] }], get)
    expect(cost).toEqual({ bytes: 20 + 30, exact: true })
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('obs/n', sharded, [0])
  })

  it("fetches the second shard's index when a page crosses shards", async () => {
    const get = vi.fn<GetShardIndex>(async () => index(5, () => 7))
    const cost = await pageCost([{ path: 'obs/n', meta: sharded, rows: [450, 550] }], get)
    expect(get.mock.calls.map((c) => c[2])).toEqual([[0], [1]])
    expect(cost).toEqual({ bytes: 14, exact: true })
  })

  it('estimates unsharded chunks as an upper bound', async () => {
    const meta: NodeMeta = { type: 'array', metadata: {}, shape: [1000], chunks: [100], dtype: 'float32' }
    const get = vi.fn<GetShardIndex>()
    expect(await pageCost([{ path: 'obs/n', meta, rows: [0, 100] }], get)).toEqual({ bytes: 400, exact: false })
    expect(get).not.toHaveBeenCalled()
  })

  it('counts only the shown columns of a 2-D array', async () => {
    const meta: NodeMeta = { type: 'array', metadata: {}, shape: [10, 80], chunks: [10, 10], dtype: 'float32' }
    expect(await pageCost([{ path: 'obsm/w', meta, rows: [0, 10], columns: 50 }], vi.fn())).toEqual({ bytes: 5 * 400, exact: false })
  })

  it('reads inner chunks across columns of a sharded 2-D array', async () => {
    // shard [10, 80] of inner [5, 40]: inner grid 2 x 2, linear index = row * 2 + col
    const meta: NodeMeta = { type: 'array', metadata: {}, shape: [10, 80], chunks: [10, 80], innerChunks: [5, 40], dtype: 'float32' }
    const get = vi.fn<GetShardIndex>(async () => index(4, (i) => 1 << i))
    // rows 0-4 (inner row 0), first 50 columns (inner cols 0 and 1) -> entries 0 and 1
    expect(await pageCost([{ path: 'obsm/w', meta, rows: [0, 5], columns: 50 }], get)).toEqual({ bytes: 1 + 2, exact: true })
  })

  it('reads every chunk for an "all" part', async () => {
    const meta: NodeMeta = { type: 'array', metadata: {}, shape: [30], chunks: [10], dtype: 'int8' }
    expect(await pageCost([{ path: 'obs/ct/categories', meta, rows: 'all' }], vi.fn())).toEqual({ bytes: 30, exact: false })
  })

  it('counts a shard that was never written (404) as nothing', async () => {
    const get = vi.fn<GetShardIndex>(async () => { throw new Error('Failed to HEAD shard: 404') })
    expect(await pageCost([{ path: 'obs/n', meta: sharded, rows: [0, 100] }], get)).toEqual({ bytes: 0, exact: true })
  })

  it('estimates the inner chunks of a shard whose index cannot be read', async () => {
    const get = vi.fn<GetShardIndex>(async () => { throw new Error('Failed to fetch') })
    // 2 inner chunks × 100 float32 elements
    expect(await pageCost([{ path: 'obs/n', meta: sharded, rows: [0, 200] }], get)).toEqual({ bytes: 800, exact: false })
  })

  it('stops at the end of the array', async () => {
    const get = vi.fn<GetShardIndex>(async () => index(5, () => 7))
    const cost = await pageCost([{ path: 'obs/n', meta: sharded, rows: [900, 1000 + 100] }], get)
    expect(get.mock.calls.map((c) => c[2])).toEqual([[1]])
    expect(cost).toEqual({ bytes: 7, exact: true })
  })

  it('costs nothing for an empty sharded array', async () => {
    const meta: NodeMeta = { ...sharded, shape: [0] }
    const get = vi.fn<GetShardIndex>()
    expect(await pageCost([{ path: 'obs/n', meta, rows: [0, 100] }], get)).toEqual({ bytes: 0, exact: true })
    expect(get).not.toHaveBeenCalled()
  })

  it('costs nothing for an empty page', async () => {
    expect(await pageCost([{ path: 'obs/n', meta: sharded, rows: [1000, 1000] }], vi.fn())).toEqual({ bytes: 0, exact: true })
  })
})

describe('partsFor', () => {
  const codes: NodeMeta = { type: 'array', metadata: {}, shape: [100], chunks: [100], dtype: 'int8' }
  const cats: NodeMeta = { type: 'array', metadata: {}, shape: [3], chunks: [3], dtype: 'string' }
  const map = new Map<string, NodeMeta>([['obs/ct/codes', codes], ['obs/ct/categories', cats]])
  const group: NodeMeta = { type: 'group', metadata: {} }

  it('includes categories until they are loaded', () => {
    expect(partsFor('obs/ct', group, 'categorical', 0, 100, map)).toEqual([
      { path: 'obs/ct/codes', meta: codes, rows: [0, 100] },
      { path: 'obs/ct/categories', meta: cats, rows: 'all' },
    ])
    expect(partsFor('obs/ct', group, 'categorical', 0, 100, map, { categoriesLoaded: true })).toEqual([
      { path: 'obs/ct/codes', meta: codes, rows: [0, 100] },
    ])
  })

  it('reads values and mask for a nullable column', () => {
    const v: NodeMeta = { type: 'array', metadata: {}, shape: [9], chunks: [9], dtype: 'int32' }
    const m: NodeMeta = { type: 'array', metadata: {}, shape: [9], chunks: [9], dtype: 'bool' }
    const nm = new Map([['obs/ni/values', v], ['obs/ni/mask', m]])
    expect(partsFor('obs/ni', group, 'nullable', 0, 9, nm)).toEqual([
      { path: 'obs/ni/values', meta: v, rows: [0, 9] },
      { path: 'obs/ni/mask', meta: m, rows: [0, 9] },
    ])
  })

  it('limits a 2-D array to the shown columns', () => {
    const w: NodeMeta = { type: 'array', metadata: {}, shape: [10, 80], chunks: [10, 10], dtype: 'float32' }
    expect(partsFor('obsm/w', w, 'array', 0, 10, new Map())).toEqual([{ path: 'obsm/w', meta: w, rows: [0, 10], columns: 50 }])
  })
})
