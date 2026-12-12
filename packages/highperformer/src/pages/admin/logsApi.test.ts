import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { GET } = vi.hoisted(() => ({ GET: vi.fn() }))
vi.mock('../../api', () => ({ api: { GET } }))

import { openLogStream, recentLogs } from './logsApi'

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe('recentLogs', () => {
  it('drops empty filters and passes before and limit', async () => {
    GET.mockResolvedValue({ data: { records: [] }, response: { ok: true, status: 200 } })
    await recentLogs({ level: 'ERROR', q: '', ds: 'crc' }, 'cur')
    expect(GET).toHaveBeenCalledWith('/api/admin/logs', {
      params: { query: { level: 'ERROR', ds: 'crc', limit: 500, before: 'cur' } },
    })
  })

  it('throws the detail on failure', async () => {
    GET.mockResolvedValue({ error: { detail: 'Logs are not available on this deployment' }, response: { ok: false, status: 404 } })
    await expect(recentLogs({})).rejects.toThrow('Logs are not available on this deployment')
  })
})

describe('openLogStream', () => {
  class FakeES {
    static last: FakeES
    onmessage: ((e: { data: string }) => void) | null = null
    onerror: (() => void) | null = null
    close = vi.fn()
    constructor(public url: string, public init: unknown) {
      FakeES.last = this
    }
  }

  it('opens with filters, parses events, reports errors and closes', () => {
    vi.stubGlobal('EventSource', FakeES)
    const onRecord = vi.fn()
    const onError = vi.fn()
    const close = openLogStream({ level: 'ERROR', q: '' }, onRecord, onError)
    expect(FakeES.last.url).toBe('/api/admin/logs/stream?level=ERROR')
    expect(FakeES.last.init).toEqual({ withCredentials: true })
    FakeES.last.onmessage?.({ data: '{"t":"x","msg":"hi"}' })
    FakeES.last.onmessage?.({ data: 'not json' })
    expect(onRecord).toHaveBeenCalledTimes(1)
    FakeES.last.onerror?.()
    expect(onError).toHaveBeenCalled()
    close()
    expect(FakeES.last.close).toHaveBeenCalled()
  })
})
