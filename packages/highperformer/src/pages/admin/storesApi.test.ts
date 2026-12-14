import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }))
vi.mock('../../api', () => ({ api: m }))

import { activateStore, addStore, deleteStore, listStores, preflightStore, refreshStore } from './storesApi'

const store = { id: 's1', datasource_id: 'src', path: 'a.zarr', label: null, is_active: false }
const ok = (data: unknown, status = 200) => ({ data, response: { ok: true, status } })
const path = { params: { path: { slug: 'alpha', store_id: 's1' } } }

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))

describe('storesApi', () => {
  it('listStores GETs the stores and unwraps the list', async () => {
    m.GET.mockResolvedValue(ok({ stores: [store] }))
    await expect(listStores('alpha')).resolves.toEqual({ data: [store] })
    expect(m.GET).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores', { params: { path: { slug: 'alpha' } } })
  })

  it('addStore POSTs the body', async () => {
    m.POST.mockResolvedValue(ok(store, 201))
    const body = { datasource_id: 'src', path: 'a.zarr', label: 'L' }
    await expect(addStore('alpha', body)).resolves.toEqual({ data: store })
    expect(m.POST).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores', { params: { path: { slug: 'alpha' } }, body })
  })

  it('addStore maps a 409 duplicate to its message', async () => {
    m.POST.mockResolvedValue({ error: { detail: 'Store already exists' }, response: { ok: false, status: 409 } })
    await expect(addStore('alpha', { datasource_id: 's', path: 'p' })).resolves.toEqual({ error: 'Store already exists' })
  })

  it('refreshStore POSTs refresh', async () => {
    m.POST.mockResolvedValue(ok(store))
    await expect(refreshStore('alpha', 's1')).resolves.toEqual({ data: store })
    expect(m.POST).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores/{store_id}/refresh', path)
  })

  it('preflightStore GETs preflight', async () => {
    const pre = { explorable_problems: ['x'], warnings: [] }
    m.GET.mockResolvedValue(ok(pre))
    await expect(preflightStore('alpha', 's1')).resolves.toEqual({ data: pre })
    expect(m.GET).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores/{store_id}/preflight', path)
  })

  it('activateStore POSTs activate and returns the dataset', async () => {
    m.POST.mockResolvedValue(ok({ slug: 'alpha' }))
    await expect(activateStore('alpha', 's1')).resolves.toEqual({ data: { slug: 'alpha' } })
    expect(m.POST).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores/{store_id}/activate', path)
  })

  it('activateStore 409 returns the problems', async () => {
    m.POST.mockResolvedValue({
      error: { detail: { message: 'Store is not explorable', problems: ['no X', 'no obs'] } },
      response: { ok: false, status: 409 },
    })
    await expect(activateStore('alpha', 's1')).resolves.toEqual({
      error: 'Store is not explorable',
      problems: ['no X', 'no obs'],
    })
  })

  it('deleteStore DELETEs and resolves on 204', async () => {
    m.DELETE.mockResolvedValue({ response: { ok: true, status: 204 } })
    await expect(deleteStore('alpha', 's1')).resolves.toEqual({ data: null })
    expect(m.DELETE).toHaveBeenCalledWith('/api/admin/datasets/{slug}/stores/{store_id}', path)
  })

  it('deleteStore maps a string detail and falls back to the status', async () => {
    m.DELETE.mockResolvedValueOnce({ error: { detail: 'Cannot delete the active store' }, response: { ok: false, status: 409 } })
    await expect(deleteStore('alpha', 's1')).resolves.toEqual({ error: 'Cannot delete the active store' })
    m.DELETE.mockResolvedValueOnce({ error: {}, response: { ok: false, status: 500 } })
    await expect(deleteStore('alpha', 's1')).resolves.toEqual({ error: 'Request failed (500)' })
  })
})
