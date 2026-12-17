import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock, PUT: putMock } }))

import { listUnboundColumns, setBinding } from './bindingsApi'

const binding = { field: 'organism', state: 'constant', column: null, constant: 'Homo sapiens', values: ['Homo sapiens'], problem: null }

describe('bindingsApi', () => {
  beforeEach(() => {
    getMock.mockReset()
    putMock.mockReset()
  })

  it('setBinding PUTs the body to the dataset field and returns the binding', async () => {
    putMock.mockResolvedValue({ data: binding, response: { ok: true, status: 200 } })
    const body = { state: 'constant' as const, constant: 'Homo sapiens' }
    await expect(setBinding('alpha', 'organism', body)).resolves.toBe(binding)
    expect(putMock).toHaveBeenCalledWith('/api/admin/datasets/{slug}/fields/{key}', {
      params: { path: { slug: 'alpha', key: 'organism' } },
      body,
    })
  })

  it('setBinding sends store only when given', async () => {
    putMock.mockResolvedValue({ data: binding, response: { ok: true, status: 200 } })
    const body = { state: 'constant' as const, constant: 'Homo sapiens' }
    await setBinding('alpha', 'organism', body, 's1')
    expect(putMock).toHaveBeenLastCalledWith('/api/admin/datasets/{slug}/fields/{key}', {
      params: { path: { slug: 'alpha', key: 'organism' }, query: { store: 's1' } },
      body,
    })
    await setBinding('alpha', 'organism', body)
    expect(putMock.mock.lastCall![1].params).not.toHaveProperty('query')
  })

  it('setBinding rejects with the detail on 422', async () => {
    putMock.mockResolvedValue({
      error: { detail: 'author_cell_type already feeds Tissue' },
      response: { ok: false, status: 422, headers: new Headers() },
    })
    await expect(setBinding('alpha', 'cell_type', { state: 'column', column: 'author_cell_type' })).rejects.toThrow(
      'author_cell_type already feeds Tissue',
    )
  })

  it('listUnboundColumns returns the columns', async () => {
    const columns = [{ name: 'leiden', dataset_count: 3 }]
    getMock.mockResolvedValue({ data: { columns }, response: { ok: true, status: 200 } })
    await expect(listUnboundColumns()).resolves.toEqual(columns)
    expect(getMock).toHaveBeenCalledWith('/api/admin/fields/unbound-columns')
  })

  it('listUnboundColumns rejects on failure', async () => {
    getMock.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } })
    await expect(listUnboundColumns()).rejects.toThrow('Request failed (500)')
  })
})
