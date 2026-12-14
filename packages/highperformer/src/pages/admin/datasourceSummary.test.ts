import { describe, expect, it } from 'vitest'
import { datasetsBySource } from './datasourceSummary'
import type { AdminDataset } from './types'

const ds = (name: string, datasource_id: string) => ({ name, datasource_id }) as AdminDataset

describe('datasetsBySource', () => {
  it('groups by datasource and sorts by name', () => {
    const map = datasetsBySource([ds('Gamma', 'a'), ds('x', 'b'), ds('Alpha', 'a'), ds('beta', 'a')])
    expect(map.get('a')!.map((d) => d.name)).toEqual(['Alpha', 'beta', 'Gamma'])
    expect(map.get('b')!.map((d) => d.name)).toEqual(['x'])
  })

  it('has no entry for a datasource without datasets', () => {
    expect(datasetsBySource([ds('x', 'b')]).has('a')).toBe(false)
  })
})
