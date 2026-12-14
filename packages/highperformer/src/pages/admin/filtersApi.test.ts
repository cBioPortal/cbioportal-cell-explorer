import { beforeEach, describe, expect, it, vi } from 'vitest'

const postMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { POST: postMock, PUT: putMock } }))

import { addFilter, reorderFilters, setFilterEnabled } from './filtersApi'

const filter = { key: 'tissue', label: 'Tissue', order: 0, enabled: true }

describe('filtersApi', () => {
  beforeEach(() => {
    postMock.mockReset()
    putMock.mockReset()
  })

  it('addFilter POSTs the field key and returns the filter', async () => {
    postMock.mockResolvedValue({ data: filter, response: { ok: true, status: 201 } })
    await expect(addFilter('tissue')).resolves.toBe(filter)
    expect(postMock).toHaveBeenCalledWith('/api/admin/filters', { body: { field: 'tissue' } })
  })

  it('setFilterEnabled PUTs enabled', async () => {
    putMock.mockResolvedValue({ data: filter, response: { ok: true, status: 200 } })
    await expect(setFilterEnabled('tissue', false)).resolves.toBe(filter)
    expect(putMock).toHaveBeenCalledWith('/api/admin/filters/{key}', {
      params: { path: { key: 'tissue' } },
      body: { enabled: false },
    })
  })

  it('reorderFilters PUTs keys and returns the filter list', async () => {
    putMock.mockResolvedValue({ data: { filters: [filter] }, response: { ok: true, status: 200 } })
    await expect(reorderFilters(['tissue'])).resolves.toEqual([filter])
    expect(putMock).toHaveBeenCalledWith('/api/admin/filters/order', { body: { keys: ['tissue'] } })
  })

  it('throws the detail on errors', async () => {
    putMock.mockResolvedValue({ error: { detail: 'at least one filter must stay on' }, response: { ok: false, status: 422 } })
    await expect(setFilterEnabled('x', false)).rejects.toThrow('at least one filter must stay on')
  })

  it('falls back to a status message', async () => {
    postMock.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(addFilter('x')).rejects.toThrow('Save failed (500)')
  })
})
