import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
const postMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock, PUT: putMock, POST: postMock } }))

import {
  confirmSuggestions,
  getValueMap,
  listMapHistory,
  restoreMap,
  runSuggestions,
  searchTerms,
  setValues,
  undoBatch,
  valueHistory,
} from './valueMapApi'

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } })
const batch = { batch_id: 'b1', applied: 2, skipped: [] }
const base = '/api/admin/datasets/{slug}/value-map'

describe('valueMapApi', () => {
  beforeEach(() => {
    getMock.mockReset()
    putMock.mockReset()
    postMock.mockReset()
  })

  it('getValueMap GETs the dataset map', async () => {
    const map = { fields: [], recorded: true }
    getMock.mockResolvedValue(ok(map))
    await expect(getValueMap('alpha')).resolves.toBe(map)
    expect(getMock).toHaveBeenCalledWith(base, { params: { path: { slug: 'alpha' } } })
  })

  it('getValueMap sends store only when given', async () => {
    getMock.mockResolvedValue(ok({ fields: [], recorded: true }))
    await getValueMap('alpha', 's1')
    expect(getMock).toHaveBeenLastCalledWith(base, { params: { path: { slug: 'alpha' }, query: { store: 's1' } } })
    await getValueMap('alpha')
    expect(getMock.mock.lastCall![1].params).not.toHaveProperty('query')
  })

  it('confirmSuggestions and runSuggestions send store only when given', async () => {
    postMock.mockResolvedValue(ok(batch))
    await confirmSuggestions('alpha', 'cell_type', ['a'], 's1')
    expect(postMock).toHaveBeenLastCalledWith(`${base}/{field}/confirm`, {
      params: { path: { slug: 'alpha', field: 'cell_type' }, query: { store: 's1' } },
      body: { values: ['a'] },
    })
    await confirmSuggestions('alpha', 'cell_type', null)
    expect(postMock.mock.lastCall![1].params).not.toHaveProperty('query')
    await runSuggestions('alpha', 'cell_type', 's1')
    expect(postMock).toHaveBeenLastCalledWith(`${base}/suggest`, {
      params: { path: { slug: 'alpha' }, query: { store: 's1' } },
      body: { field: 'cell_type' },
    })
    await runSuggestions('alpha', null)
    expect(postMock.mock.lastCall![1].params).not.toHaveProperty('query')
  })

  it('setValues PUTs the changes for one field', async () => {
    putMock.mockResolvedValue(ok(batch))
    const changes = [{ value: 'T cell', target: 'CL:0000084', status: 'confirmed' as const }]
    await expect(setValues('alpha', 'cell_type', changes)).resolves.toBe(batch)
    expect(putMock).toHaveBeenCalledWith(`${base}/{field}`, {
      params: { path: { slug: 'alpha', field: 'cell_type' } },
      body: { changes },
    })
  })

  it('confirmSuggestions POSTs the values, or null for all', async () => {
    postMock.mockResolvedValue(ok(batch))
    await confirmSuggestions('alpha', 'cell_type', null)
    expect(postMock).toHaveBeenCalledWith(`${base}/{field}/confirm`, {
      params: { path: { slug: 'alpha', field: 'cell_type' } },
      body: { values: null },
    })
  })

  it('runSuggestions POSTs the field, or null for all fields', async () => {
    postMock.mockResolvedValue(ok(batch))
    await runSuggestions('alpha', null)
    expect(postMock).toHaveBeenCalledWith(`${base}/suggest`, {
      params: { path: { slug: 'alpha' } },
      body: { field: null },
    })
  })

  it('listMapHistory GETs batches, newest first, from before a cursor', async () => {
    const batches = [{ batch_id: 'b1', action: 'mixed' }]
    getMock.mockResolvedValue(ok({ batches }))
    await expect(listMapHistory('alpha', '2026-12-01T00:00:00Z')).resolves.toBe(batches)
    expect(getMock).toHaveBeenCalledWith(`${base}/history`, {
      params: { path: { slug: 'alpha' }, query: { before: '2026-12-01T00:00:00Z' } },
    })
  })

  it('valueHistory GETs the rows for one value', async () => {
    const rows = [{ batch_id: 'b1' }]
    getMock.mockResolvedValue(ok({ rows }))
    await expect(valueHistory('alpha', 'cell_type', 'T cell')).resolves.toBe(rows)
    expect(getMock).toHaveBeenCalledWith(`${base}/{field}/history`, {
      params: { path: { slug: 'alpha', field: 'cell_type' }, query: { value: 'T cell' } },
    })
  })

  it('undoBatch POSTs the batch id', async () => {
    postMock.mockResolvedValue(ok(batch))
    await expect(undoBatch('alpha', 'b1')).resolves.toBe(batch)
    expect(postMock).toHaveBeenCalledWith(`${base}/undo`, {
      params: { path: { slug: 'alpha' } },
      body: { batch_id: 'b1' },
    })
  })

  it('restoreMap POSTs the time and field', async () => {
    postMock.mockResolvedValue(ok(batch))
    await restoreMap('alpha', '2026-12-01T00:00:00Z', 'cell_type')
    expect(postMock).toHaveBeenCalledWith(`${base}/restore`, {
      params: { path: { slug: 'alpha' } },
      body: { at: '2026-12-01T00:00:00Z', field: 'cell_type' },
    })
  })

  it('searchTerms GETs the hits for a field', async () => {
    const results = [{ term_id: 'MONDO:0005575', label: 'colorectal cancer', ontology: 'MONDO', matched: null }]
    getMock.mockResolvedValue(ok({ field: 'disease', results }))
    await expect(searchTerms('disease', 'colo', 10)).resolves.toBe(results)
    expect(getMock).toHaveBeenCalledWith('/api/admin/terms', {
      params: { query: { field: 'disease', q: 'colo', limit: 10 } },
    })
  })

  it('surfaces the detail and request ref on 422', async () => {
    putMock.mockResolvedValue({
      error: { detail: 'Unknown term CL:9' },
      response: { ok: false, status: 422, headers: new Headers({ 'x-request-id': 'abc123' }) },
    })
    await expect(setValues('alpha', 'cell_type', [])).rejects.toThrow('Unknown term CL:9 (ref abc123)')
  })

  it('falls back to a status message', async () => {
    getMock.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(getValueMap('alpha')).rejects.toThrow('Request failed (500)')
  })
})
