import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ PUT: vi.fn(), DELETE: vi.fn() }))
vi.mock('../../api', () => ({ api: m }))

import { clearDescriptor, setDescriptor } from './descriptorsApi'

const store = { id: 's1' }
const url = '/api/admin/datasets/{slug}/stores/{store_id}/descriptors/{name}'
const params = { params: { path: { slug: 'alpha', store_id: 's1', name: 'gene_symbol_column' } } }

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))

describe('descriptorsApi', () => {
  it('setDescriptor PUTs {value} and returns the store', async () => {
    m.PUT.mockResolvedValue({ data: store, response: { ok: true, status: 200 } })
    await expect(setDescriptor('alpha', 's1', 'gene_symbol_column', null)).resolves.toEqual(store)
    expect(m.PUT).toHaveBeenCalledWith(url, { ...params, body: { value: null } })
  })

  it('setDescriptor throws the 422 detail', async () => {
    m.PUT.mockResolvedValue({ error: { detail: "var column 'x' not in this store" }, response: { ok: false, status: 422 } })
    await expect(setDescriptor('alpha', 's1', 'gene_symbol_column', 'x')).rejects.toThrow("var column 'x' not in this store")
  })

  it('clearDescriptor DELETEs and returns the store', async () => {
    m.DELETE.mockResolvedValue({ data: store, response: { ok: true, status: 200 } })
    await expect(clearDescriptor('alpha', 's1', 'gene_symbol_column')).resolves.toEqual(store)
    expect(m.DELETE).toHaveBeenCalledWith(url, params)
  })

  it('clearDescriptor falls back to the status when there is no detail', async () => {
    m.DELETE.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(clearDescriptor('alpha', 's1', 'gene_symbol_column')).rejects.toThrow('Request failed (500)')
  })
})
