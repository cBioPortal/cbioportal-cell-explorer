import { describe, expect, it } from 'vitest'
import { datasetForStore } from './storeView'
import type { AdminStore } from './storesApi'
import type { AdminDataset, FieldBinding } from './types'

const link = (field: string, column: string): FieldBinding => ({ field, state: 'column', column, constant: null, values: null, problem: null })
const store = (o: Partial<AdminStore>): AdminStore => ({
  id: 's', datasource_id: 'src', path: 'p.zarr', label: null, version: 2, is_active: false, last_live_at: null, created_at: '',
  metadata: null, explorable_problems: [], descriptors: null, bindings: [], default_view: null, ...o,
})
const dataset = {
  slug: 'alpha', name: 'Alpha', is_public: true,
  metadata: { n_obs: 10 }, bindings: [link('cell_type', 'ct')], default_view: { pointSize: 3 },
} as unknown as AdminDataset

describe('datasetForStore', () => {
  it('is the dataset itself for the active store', () => {
    expect(datasetForStore(dataset, store({ id: 'a', is_active: true, bindings: [link('cell_type', 'x')] }))).toBe(dataset)
  })

  it("takes a draft's metadata, links and default view; the rest stays the dataset's", () => {
    const md = { n_obs: 99 } as unknown as AdminStore['metadata']
    const draft = store({ id: 'b', metadata: md, bindings: [link('cell_type', 'CellType')], default_view: null })
    const d = datasetForStore(dataset, draft)
    expect(d.metadata).toBe(md)
    expect(d.bindings).toEqual([link('cell_type', 'CellType')])
    expect(d.default_view).toBeNull()
    expect(d.name).toBe('Alpha')
    expect(d.is_public).toBe(true)
  })
})
