import { describe, expect, it } from 'vitest'
import { shardIndexRows, type ShardIndexEntry } from './shardIndex'

// Chunks 0–2 empty, 3 populated, 4 empty, 5–6 populated, 7–9 empty.
const sizes = [0, 0, 0, 40, 0, 10, 20, 0, 0, 0]
const entries: ShardIndexEntry[] = sizes.map((n, index) => ({
  index,
  offset: n ? BigInt(index * 100) : -1n,
  nbytes: BigInt(n),
}))

describe('shardIndexRows', () => {
  it('merges each run of consecutive empty chunks into one row', () => {
    const rows = shardIndexRows(entries, true)
    expect(rows.map((r) => (r.kind === 'empty' ? `${r.first}-${r.last}` : r.entry.index))).toEqual([
      '0-2', 3, '4-4', 5, 6, '7-9',
    ])
  })

  it('keeps one row per chunk when not merging', () => {
    const rows = shardIndexRows(entries, false)
    expect(rows).toHaveLength(10)
    expect(rows[0]).toEqual({ kind: 'empty', first: 0, last: 0 })
    expect(rows[3]).toEqual({ kind: 'chunk', entry: entries[3] })
  })
})
