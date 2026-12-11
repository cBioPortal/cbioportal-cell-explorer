import { describe, expect, it } from 'vitest'
import { columnSpeeds } from './strataSpeed'
import type { AdminDataset } from './types'

const cat = (name: string) => ({ name, dtype: 'categorical' })
const num = (name: string) => ({ name, dtype: 'numeric' })

function ds(strata: unknown, columns: object[]): AdminDataset {
  return { metadata: { obs_columns: columns, strata } } as unknown as AdminDataset
}

const strata = {
  schema_version: '1',
  atomic: { axes: ['cell_type', 'donor_id', 'tissue'], n_strata: 30 },
  coarse: [
    { slug: 'cell_type', axes: ['cell_type'], n_strata: 5 },
    { slug: 'cell_type_tissue', axes: ['cell_type', 'tissue'], n_strata: 12 },
  ],
}

describe('columnSpeeds', () => {
  it('follows the chat tools: single-axis shortcut, then grouping column, then raw scan', () => {
    const rows = columnSpeeds(ds(strata, [cat('tissue'), cat('Phase'), cat('cell_type'), cat('donor_id'), num('n_counts')]))
    expect(rows.map((r) => [r.name, r.speed])).toEqual([
      ['cell_type', 'instant'],
      ['donor_id', 'fast'],
      ['tissue', 'fast'],
      ['Phase', 'slow'],
    ])
  })

  it('a multi-axis shortcut alone does not make a column instant', () => {
    const rows = columnSpeeds(ds(strata, [cat('tissue')]))
    expect(rows[0]).toMatchObject({ name: 'tissue', speed: 'fast' })
  })

  it('marks every categorical column slow when there are no strata tables', () => {
    const rows = columnSpeeds(ds({ schema_version: null, atomic: null, coarse: [] }, [cat('cell_type'), cat('tissue')]))
    expect(rows.every((r) => r.speed === 'slow')).toBe(true)
    expect(rows[0].reason).toBe('No strata tables; reads the raw data')
  })

  it('treats a grouping table without shortcut tables as slow, because chat only loads strata with shortcut tables', () => {
    const only = { schema_version: '1', atomic: { axes: ['cell_type'], n_strata: 5 }, coarse: [] }
    const rows = columnSpeeds(ds(only, [cat('cell_type')]))
    expect(rows).toEqual([{ name: 'cell_type', speed: 'slow', reason: 'No shortcut tables; chat does not use strata for this dataset' }])
  })

  it('returns nothing when the strata state is unknown', () => {
    expect(columnSpeeds(ds(null, [cat('cell_type')]))).toEqual([])
    expect(columnSpeeds({ metadata: null } as unknown as AdminDataset)).toEqual([])
  })
})
