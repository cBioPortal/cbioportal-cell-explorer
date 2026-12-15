import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useConformance } from './conformanceApi'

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
