import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useConformance, useCoverage, type Conformance } from './conformanceApi'

const getMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock } }))

const reply = (level: string) => ({ data: { level }, response: { ok: true } })

describe('useConformance', () => {
  beforeEach(() => getMock.mockReset())

  it('refetches when the version changes', async () => {
    getMock.mockResolvedValueOnce(reply('explorable')).mockResolvedValueOnce(reply('harmonised'))
    const { result, rerender } = renderHook(({ v }) => useConformance('a', 's', v), { initialProps: { v: 0 } })
    await waitFor(() => expect(result.current?.level).toBe('explorable'))
    rerender({ v: 1 })
    await waitFor(() => expect(result.current?.level).toBe('harmonised'))
    expect(getMock).toHaveBeenCalledTimes(2)
  })
})

describe('useCoverage', () => {
  beforeEach(() => getMock.mockReset())

  it('gives each dataset its level, with what blocks the next level filed under that level', async () => {
    const missing = [{ text: 'Disease: 3 values not confirmed', tab: 'ontology', field: 'disease' }]
    getMock.mockResolvedValueOnce({
      data: { datasets: [{ slug: 'a', level: 'described', missing }, { slug: 'b', level: 'harmonised', missing: [] }] },
      response: { ok: true },
    })
    const { result } = renderHook(() => useCoverage())
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current).toBeInstanceOf(Map))
    const byslug = result.current as Map<string, Conformance>
    expect(byslug.get('a')).toEqual({ schema_version: '', level: 'described', missing: { harmonised: missing } })
    expect(byslug.get('b')).toEqual({ schema_version: '', level: 'harmonised', missing: {} })
  })

  it('reports a failed request', async () => {
    getMock.mockResolvedValueOnce({ error: { detail: 'Forbidden' }, response: { ok: false, status: 403 } })
    const { result } = renderHook(() => useCoverage())
    await waitFor(() => expect(result.current).toBe('error'))
  })
})
