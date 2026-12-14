import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
const putMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock, PUT: putMock } }))

import { saveFacetColumns } from './saveFacetColumns'
import { useAdminData } from './useAdminData'
import type { AdminDataset } from './types'

const ds = (id: number, extra: Record<string, unknown> = {}) =>
  ({ id, slug: `d${id}`, facet_columns: {}, ...extra }) as unknown as AdminDataset

describe('saveFacetColumns', () => {
  beforeEach(() => {
    getMock.mockReset()
    putMock.mockReset()
  })

  it('resolves with the returned dataset and sends only facet_columns', async () => {
    const updated = ds(1, { facet_columns: { tissue: 'organ' } })
    putMock.mockResolvedValue({ data: updated, response: { ok: true, status: 200 } })
    const next = { tissue: 'organ' }
    await expect(saveFacetColumns('d1', next)).resolves.toBe(updated)
    expect(putMock).toHaveBeenCalledWith('/api/admin/datasets/{slug}', {
      params: { path: { slug: 'd1' } },
      body: { facet_columns: next },
    })
  })

  it('rejects with the detail message on 422', async () => {
    putMock.mockResolvedValue({
      error: { detail: 'a column can feed only one filter: x' },
      response: { ok: false, status: 422 },
    })
    await expect(saveFacetColumns('d1', { a: 'x', b: 'x' })).rejects.toThrow('a column can feed only one filter: x')
  })
})

describe('useAdminData.replaceDataset', () => {
  it('swaps the dataset with the matching id', async () => {
    const ok = (key: string, items: unknown[]) => ({ data: { [key]: items }, response: { status: 200 } })
    getMock.mockImplementation(async (path: string) => {
      if (path === '/api/admin/datasets') return ok('datasets', [ds(1), ds(2)])
      if (path === '/api/admin/fields') return ok('fields', [])
      return ok(path.split('/').pop()!, [])
    })
    const { result } = renderHook(() => useAdminData())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    const replacement = ds(2, { facet_columns: { tissue: 'organ' } })
    act(() => result.current.replaceDataset(replacement))
    expect(result.current.datasets[1]).toBe(replacement)
    expect(result.current.datasets[0].id).toBe(1)
  })
})

describe('useAdminData filters + reload', () => {
  it('loads all filters and reload refetches datasets, fields and filters', async () => {
    const ok = (key: string, items: unknown[]) => ({ data: { [key]: items }, response: { status: 200 } })
    let filters = [{ key: 'a' }]
    getMock.mockReset()
    getMock.mockImplementation(async (path: string) => {
      if (path === '/api/admin/filters') return ok('filters', filters)
      if (path === '/api/admin/datasets') return ok('datasets', [])
      if (path === '/api/admin/fields') return ok('fields', [])
      return ok(path.split('/').pop()!, [])
    })
    const { result } = renderHook(() => useAdminData())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.filters).toEqual([{ key: 'a' }])
    filters = [{ key: 'a' }, { key: 'b' }]
    getMock.mockClear()
    await act(async () => { await result.current.reload() })
    expect(result.current.filters).toHaveLength(2)
    const paths = getMock.mock.calls.map((c) => c[0])
    expect(paths).toEqual(expect.arrayContaining(['/api/admin/datasets', '/api/admin/fields', '/api/admin/filters']))
  })
})

const FIELD = {
  key: 'f', label: 'F', kind: 'custom', canonical: 'f', suggested: [], description: null, filter: { order: 5, enabled: true },
}

describe('useAdminData.reload', () => {
  const ok = (key: string, items: unknown[]) => ({ data: { [key]: items }, response: { status: 200 } })
  const setup = (opts: { datasets: unknown[]; filters: unknown[]; fail?: () => boolean }) => {
    getMock.mockReset()
    getMock.mockImplementation(async (path: string) => {
      if (opts.fail?.() && path === '/api/admin/filters') return { error: {}, response: { status: 500 } }
      if (path === '/api/admin/filters') return ok('filters', opts.filters)
      if (path === '/api/admin/datasets') return ok('datasets', opts.datasets)
      if (path === '/api/admin/fields') return ok('fields', [FIELD])
      return ok(path.split('/').pop()!, [])
    })
  }

  it('keeps current data and rejects when the reload fails', async () => {
    let failing = false
    setup({ datasets: [ds(1)], filters: [{ key: 'a' }], fail: () => failing })
    const { result } = renderHook(() => useAdminData())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    failing = true
    await act(async () => {
      await expect(result.current.reload()).rejects.toThrow('Request failed (500)')
    })
    expect(result.current.status).toBe('ready')
    expect(result.current.datasets).toHaveLength(1)
    expect(result.current.fields).toEqual([FIELD])
    expect(result.current.facets).toEqual([{ key: 'f', label: 'F', canonical: 'f', suggested: [], order: 5 }])
    expect(result.current.filters).toEqual([{ key: 'a' }])
  })

  it('replaces datasets and filters on success', async () => {
    const opts = { datasets: [ds(1)] as unknown[], filters: [{ key: 'a' }] as unknown[] }
    setup(opts)
    const { result } = renderHook(() => useAdminData())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    opts.datasets = [ds(1), ds(2)]
    opts.filters = [{ key: 'b' }]
    await act(async () => { await result.current.reload() })
    expect(result.current.datasets).toHaveLength(2)
    expect(result.current.filters).toEqual([{ key: 'b' }])
  })
})
