import { beforeEach, describe, expect, it, vi } from 'vitest'

const postMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { POST: postMock, PUT: putMock } }))

import { addFilter, reorderFilters, updateFilter } from './filtersApi'

const filter = { key: 'tissue', label: 'Tissue', order: 0, canonical: '', suggested: [], enabled: true }

describe('filtersApi', () => {
  beforeEach(() => {
    postMock.mockReset()
    putMock.mockReset()
  })

  it('addFilter POSTs the body and returns the filter', async () => {
    postMock.mockResolvedValue({ data: filter, response: { ok: true, status: 201 } })
    const body = { key: 'tissue', label: 'Tissue', canonical: '', suggested: [] }
    await expect(addFilter(body)).resolves.toBe(filter)
    expect(postMock).toHaveBeenCalledWith('/api/admin/filters', { body })
  })

  it('updateFilter PUTs only the given fields', async () => {
    putMock.mockResolvedValue({ data: filter, response: { ok: true, status: 200 } })
    await expect(updateFilter('tissue', { enabled: false })).resolves.toBe(filter)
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
    postMock.mockResolvedValue({ error: { detail: 'duplicate key' }, response: { ok: false, status: 422 } })
    await expect(addFilter({ key: 'x', label: 'X', canonical: '', suggested: [] })).rejects.toThrow('duplicate key')
  })

  it('falls back to a status message', async () => {
    putMock.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(updateFilter('x', { label: 'Y' })).rejects.toThrow('Save failed (500)')
  })
})
