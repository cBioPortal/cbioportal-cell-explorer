import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminLogs from './AdminLogs'
import { openLogStream, recentLogs } from './logsApi'
import { listUsers } from './usersApi'

vi.mock('./logsApi', () => ({ recentLogs: vi.fn(), openLogStream: vi.fn() }))
vi.mock('./usersApi', () => ({ listUsers: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

const ANN = '11111111-aaaa-bbbb-cccc-000000000001'
const UNKNOWN = '99999999-aaaa-bbbb-cccc-000000000002'

const access = {
  t: '2026-12-12T10:00:02Z', lvl: 'INFO', kind: 'access', msg: 'request', pod: 'p1',
  req: 'req-1', user_id: ANN, ds: 'crc', method: 'GET', route: '/api/datasets/{slug}', status: 200, ms: 12,
}
const app = {
  t: '2026-12-12T10:00:01Z', lvl: 'ERROR', kind: 'app', msg: 'something broke', pod: 'p1',
  req: 'req-2', user_id: UNKNOWN, exc: 'Traceback: ValueError boom', trace: 'trace-abc',
}

let onRecord: (r: unknown) => void
let onError: () => void
const close = vi.fn()

beforeEach(() => {
  localStorage.setItem('cellExplorer.adminLogs.hiddenColumns', '[]') // every column; the default hides User and Dataset
  vi.mocked(listUsers).mockResolvedValue({ users: [{ id: ANN, name: 'Ann Lee', email: 'ann@example.org' }], total: 1 } as never)
  vi.mocked(recentLogs).mockResolvedValue({
    records: [access, app], source: 'kubernetes', source_note: null, next_cursor: 'cur-1', oldest: '2026-12-12T08:00:00Z',
  } as never)
  vi.mocked(openLogStream).mockImplementation(((_f: unknown, r: (x: unknown) => void, e: () => void) => {
    onRecord = r
    onError = e
    return close
  }) as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage() {
  render(<MemoryRouter><AdminLogs /></MemoryRouter>)
}

async function pick(label: string, option: string) {
  const sel = screen.getByRole('combobox', { name: label })
  fireEvent.mouseDown(sel)
  fireEvent.click(await screen.findByTitle(option))
}

describe('AdminLogs', () => {
  it('a ?dataset= link filters the loaded pages and the live stream by that dataset', async () => {
    render(<MemoryRouter initialEntries={['/admin/logs?dataset=abc']}><AdminLogs /></MemoryRouter>)
    await waitFor(() => expect(recentLogs).toHaveBeenCalled())
    expect(vi.mocked(recentLogs).mock.calls[0][0]).toMatchObject({ ds: 'abc' })
    await waitFor(() => expect(openLogStream).toHaveBeenCalled())
    expect(vi.mocked(openLogStream).mock.calls[0][0]).toMatchObject({ ds: 'abc' })
    expect((screen.getByPlaceholderText('Dataset') as HTMLInputElement).value).toBe('abc')
  })

  it('renders records newest first with access and app formats', async () => {
    renderPage()
    expect(await screen.findByText('GET /api/datasets/{slug} 200 12 ms')).toBeTruthy()
    expect(screen.getByText('something broke')).toBeTruthy()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).queryByText('GET /api/datasets/{slug} 200 12 ms')).toBeTruthy()
  })

  it('shows the user email and shortens unknown ids', async () => {
    renderPage()
    expect(await screen.findByText('ann@example.org')).toBeTruthy()
    expect(screen.getByText('99999999')).toBeTruthy()
  })

  it('falls back to the display name when a user has no email', async () => {
    vi.mocked(listUsers).mockResolvedValue({ users: [{ id: ANN, name: 'Ann Lee', email: null }], total: 1 } as never)
    renderPage()
    expect(await screen.findByText('Ann Lee')).toBeTruthy()
  })

  it('shows the display name and full id on hover', async () => {
    renderPage()
    fireEvent.mouseEnter(await screen.findByText('ann@example.org'))
    expect(await screen.findByText(`Ann Lee · ${ANN}`)).toBeTruthy()
  })

  it('filters call recentLogs with params and reopen the stream', async () => {
    renderPage()
    await screen.findByText('ann@example.org')
    const opens = vi.mocked(openLogStream).mock.calls.length
    await pick('Level', 'ERROR')
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toMatchObject({ level: 'ERROR' }),
    )
    await pick('User', 'ann@example.org')
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toMatchObject({ level: 'ERROR', user_id: ANN }),
    )
    await pick('Kind', 'access')
    await pick('Status', '5xx')
    fireEvent.change(screen.getByPlaceholderText('Dataset'), { target: { value: 'crc' } })
    fireEvent.keyDown(screen.getByPlaceholderText('Dataset'), { key: 'Enter' })
    const search = screen.getByPlaceholderText('Search messages')
    fireEvent.change(search, { target: { value: 'boom' } })
    fireEvent.keyDown(search, { key: 'Enter', keyCode: 13 })
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toEqual({
        level: 'ERROR', user_id: ANN, kind: 'access', status_class: '5xx', ds: 'crc', q: 'boom',
      }),
    )
    expect(vi.mocked(openLogStream).mock.calls.length).toBeGreaterThan(opens)
    expect(vi.mocked(openLogStream).mock.calls.at(-1)![0]).toMatchObject({ level: 'ERROR', q: 'boom' })
  })

  it('live is on by default, prepends records, and closes when toggled off', async () => {
    renderPage()
    await screen.findByText('ann@example.org')
    expect(openLogStream).toHaveBeenCalled()
    act(() => onRecord({ t: '2026-12-12T10:00:09Z', lvl: 'INFO', kind: 'app', msg: 'fresh one' }))
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('fresh one')).toBeTruthy()
    close.mockClear()
    fireEvent.click(screen.getByRole('switch', { name: 'Live' }))
    expect(close).toHaveBeenCalled()
  })

  it('hides and shows columns from the Columns menu, and remembers the choice', async () => {
    renderPage()
    await screen.findByText('ann@example.org')
    const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers()).toEqual(expect.arrayContaining(['Pod', 'User']))
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Pod' }))
    await waitFor(() => expect(headers()).not.toContain('Pod'))
    expect(headers()).toEqual(expect.arrayContaining(['Time', 'User', 'Message']))
    expect(screen.queryByRole('checkbox', { name: 'Time' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Message' })).toBeNull()
    cleanup()
    renderPage()
    await screen.findByText('ann@example.org')
    expect(headers()).not.toContain('Pod')
    localStorage.clear()
  })

  it.each([['nothing saved', null], ['an unreadable saved choice', 'not json']])(
    'hides the User and Dataset columns by default (%s)',
    async (_, saved) => {
      localStorage.clear()
      if (saved !== null) localStorage.setItem('cellExplorer.adminLogs.hiddenColumns', saved)
      renderPage()
      await screen.findByText('something broke')
      const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
      expect(headers).not.toContain('User')
      expect(headers).not.toContain('Dataset')
      expect(headers).toEqual(expect.arrayContaining(['Time', 'Level', 'Kind', 'Request ID', 'Pod', 'Message']))
      localStorage.clear()
    },
  )

  it('skips a live record already loaded by the first fetch', async () => {
    renderPage()
    await screen.findByText('something broke')
    act(() => onRecord({ ...app }))
    act(() => onRecord({ t: '2026-12-12T10:00:09Z', lvl: 'INFO', kind: 'app', msg: 'fresh one' }))
    expect(screen.getAllByText('something broke')).toHaveLength(1)
    expect(screen.getByText('fresh one')).toBeTruthy()
  })

  it('stops live mode with a notice when the stream errors', async () => {
    renderPage()
    await screen.findByText('ann@example.org')
    act(() => onError())
    expect(await screen.findByText(/Live stream stopped/)).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Live' }).getAttribute('aria-checked')).toBe('false')
  })

  it('loads older with the cursor, hides it when exhausted, and shows where history starts', async () => {
    renderPage()
    expect(await screen.findByText(/History starts at/)).toBeTruthy()
    vi.mocked(recentLogs).mockResolvedValueOnce({
      records: [{ t: '2026-12-12T09:00:00Z', lvl: 'INFO', kind: 'app', msg: 'older line' }],
      source: 'kubernetes', source_note: null, next_cursor: null, oldest: '2026-12-12T08:00:00Z',
    } as never)
    fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
    expect(await screen.findByText('older line')).toBeTruthy()
    expect(vi.mocked(recentLogs).mock.calls.at(-1)![1]).toBe('cur-1')
    expect(screen.queryByRole('button', { name: 'Load older' })).toBeNull()
  })

  it('shows the source note, and the off message', async () => {
    vi.mocked(recentLogs).mockResolvedValue({
      records: [], source: 'kubernetes', source_note: 'Showing 2 of 3 pods', next_cursor: null, oldest: null,
    } as never)
    renderPage()
    expect(await screen.findByText('Showing 2 of 3 pods')).toBeTruthy()
    cleanup()
    vi.mocked(recentLogs).mockRejectedValue(new Error('Logs are not available on this deployment'))
    renderPage()
    expect(await screen.findByText('Logs are not available on this deployment')).toBeTruthy()
  })

  it('shows kind, short request id and short pod columns', async () => {
    vi.mocked(recentLogs).mockResolvedValue({
      records: [{ ...access, pod: 'cell-explorer-7d9f8b-xk2lp', req: 'r-0123456789ab' }],
      source: 'kubernetes', source_note: null, next_cursor: null, oldest: null,
    } as never)
    renderPage()
    await screen.findByText('GET /api/datasets/{slug} 200 12 ms')
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(expect.arrayContaining(['Kind', 'Request ID', 'Pod']))
    const row = screen.getAllByRole('row')[1]
    expect(within(row).getByText('access')).toBeTruthy()
    expect(within(row).getByText('xk2lp').getAttribute('title')).toBe('cell-explorer-7d9f8b-xk2lp')
    expect(within(row).getByRole('button', { name: 'r-012345' }).getAttribute('title')).toBe('r-0123456789ab')
  })

  it('clicking a request id filters to that request without opening the drawer', async () => {
    renderPage()
    await screen.findByText('GET /api/datasets/{slug} 200 12 ms')
    fireEvent.click(screen.getByRole('button', { name: 'req-1' }))
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toMatchObject({ q: 'req-1' }),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens a drawer with JSON, traceback and links', async () => {
    renderPage()
    fireEvent.click(await screen.findByText('GET /api/datasets/{slug} 200 12 ms'))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText(/"route": "\/api\/datasets\/{slug}"/)).toBeTruthy()
    expect(within(dlg).getByRole('link', { name: /ann@example.org/ }).getAttribute('href')).toBe(`/admin/users/${ANN}`)
    expect(within(dlg).getByRole('link', { name: /crc/ }).getAttribute('href')).toBe('/admin/datasets/crc')
    fireEvent.click(within(dlg).getByRole('button', { name: 'All lines for this request' }))
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toMatchObject({ q: 'req-1' }),
    )
  })

  it('shows the traceback and trace id for an error row', async () => {
    renderPage()
    fireEvent.click(await screen.findByText('something broke'))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('Traceback: ValueError boom')).toBeTruthy()
    expect(within(dlg).getByText('trace-abc')).toBeTruthy()
  })
  it('shows ADMIN_API_KEY as-is in the user column', async () => {
    vi.mocked(recentLogs).mockResolvedValue({
      records: [{ t: '2026-12-12T10:00:05Z', lvl: 'INFO', kind: 'access', method: 'GET', route: '/x', status: 200, ms: 1, user_id: 'ADMIN_API_KEY' }],
      source: 'kubernetes', source_note: null, next_cursor: null, oldest: null,
    } as never)
    renderPage()
    expect(await screen.findByText('ADMIN_API_KEY')).toBeTruthy()
  })

  it('drops a stale Load older result after a filter change', async () => {
    renderPage()
    await screen.findByText('ann@example.org')
    let resolveOlder!: (v: unknown) => void
    vi.mocked(recentLogs).mockImplementationOnce(() => new Promise((res) => { resolveOlder = res }) as never)
    fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
    vi.mocked(recentLogs).mockResolvedValueOnce({
      records: [{ t: '2026-12-12T10:05:00Z', lvl: 'ERROR', kind: 'app', msg: 'new filter row' }],
      source: 'kubernetes', source_note: null, next_cursor: 'cur-new', oldest: '2026-12-12T09:30:00Z',
    } as never)
    await pick('Level', 'ERROR')
    expect(await screen.findByText('new filter row')).toBeTruthy()
    await act(async () => {
      resolveOlder({
        records: [{ t: '2026-12-12T07:00:00Z', lvl: 'INFO', kind: 'app', msg: 'stale old row' }],
        source: 'kubernetes', source_note: null, next_cursor: null, oldest: '2026-12-12T06:00:00Z',
      })
    })
    expect(screen.queryByText('stale old row')).toBeNull()
    expect(screen.getByRole('button', { name: 'Load older' })).toBeTruthy()
  })

  it('renders records that share t/pod/req/msg/route without key warnings', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const base = { t: '2026-12-12T10:00:00Z', lvl: 'INFO', kind: 'access', pod: 'p1', req: 'r', msg: 'request', method: 'GET', route: '/same' }
    vi.mocked(recentLogs).mockResolvedValue({
      records: [{ ...base, status: 200, ms: 1 }, { ...base, status: 500, ms: 2 }],
      source: 'kubernetes', source_note: null, next_cursor: null, oldest: null,
    } as never)
    renderPage()
    expect(await screen.findByText('GET /same 200 1 ms')).toBeTruthy()
    expect(screen.getByText('GET /same 500 2 ms')).toBeTruthy()
    expect(spy.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false)
    spy.mockRestore()
  })

  describe('Load older chaining', () => {
    const T = ['2026-12-10T10:00:00Z', '2026-12-09T10:00:00Z', '2026-12-08T10:00:00Z']
    const page = (records: unknown[], next_cursor: string | null, searched_to: string | null) =>
      ({ records, source: 'file', source_note: null, next_cursor, oldest: null, searched_to }) as never
    const recCalls = () => vi.mocked(recentLogs).mock.calls

    async function loaded() {
      vi.mocked(recentLogs).mockReset() // drop unconsumed once-values from a previous test
      vi.mocked(recentLogs).mockResolvedValueOnce({
        records: [access], source: 'file', source_note: null, next_cursor: 'c0', oldest: null, searched_to: null,
      } as never)
      renderPage()
      await screen.findByText('GET /api/datasets/{slug} 200 12 ms')
    }

    it('chains empty older pages until one has records', async () => {
      await loaded()
      vi.mocked(recentLogs)
        .mockResolvedValueOnce(page([], 'c1', T[0]))
        .mockResolvedValueOnce(page([], 'c2', T[1]))
        .mockResolvedValueOnce(page([{ t: T[2], lvl: 'INFO', kind: 'app', msg: 'found it' }], null, T[2]))
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      expect(await screen.findByText('found it')).toBeTruthy()
      expect(recCalls().slice(1).map((c) => c[1])).toEqual(['c0', 'c1', 'c2'])
      expect(screen.queryByText(/No matches back to/)).toBeNull()
    })

    it('asks after five empty pages', async () => {
      await loaded()
      let n = 0
      vi.mocked(recentLogs).mockImplementation((async () => page([], `cN${++n}`, T[0])) as never)
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      expect(await screen.findByText(/No matches back to/)).toBeTruthy()
      expect(recCalls()).toHaveLength(6)
      expect(screen.getByText(/No matches back to/).textContent).toContain(new Date(T[0]).toLocaleString())
      expect(screen.getByRole('button', { name: 'Keep searching' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Load older' })).toBeNull()
    })

    it('keep searching continues from the last cursor', async () => {
      await loaded()
      let n = 0
      vi.mocked(recentLogs).mockImplementation((async () => page([], `cN${++n}`, T[0])) as never)
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Keep searching' }))
      await waitFor(() => expect(recCalls()).toHaveLength(11))
      expect(recCalls()[6][1]).toBe('cN5')
      await screen.findByRole('button', { name: 'Keep searching' })
    })

    it('drops a chain after a filter change', async () => {
      await loaded()
      let resolveOlder!: (v: unknown) => void
      vi.mocked(recentLogs).mockImplementationOnce(() => new Promise((res) => { resolveOlder = res }) as never)
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      vi.mocked(recentLogs).mockResolvedValueOnce(page([{ t: T[0], lvl: 'ERROR', kind: 'app', msg: 'new filter row' }], 'cn', T[0]))
      await pick('Level', 'ERROR')
      await screen.findByText('new filter row')
      const before = recCalls().length
      await act(async () => {
        resolveOlder(page([], 'c1', T[1]))
      })
      expect(recCalls()).toHaveLength(before)
      expect(screen.queryByText(/No matches back to/)).toBeNull()
    })

    it('keeps the last known search time when a later empty page has none', async () => {
      await loaded()
      let n = 0
      vi.mocked(recentLogs).mockImplementation((async () => {
        n += 1
        return page([], `cN${n}`, n < 5 ? T[1] : null)
      }) as never)
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      expect((await screen.findByText(/No matches back to/)).textContent).toContain(new Date(T[1]).toLocaleString())
    })

    it('clears an earlier Load older error when a new search runs', async () => {
      await loaded()
      vi.mocked(recentLogs).mockRejectedValueOnce(new Error('older failed'))
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      expect(await screen.findByText('older failed')).toBeTruthy()
      let n = 0
      vi.mocked(recentLogs).mockImplementation((async () => page([], `cN${++n}`, T[0])) as never)
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      await screen.findByText(/No matches back to/)
      expect(screen.queryByText('older failed')).toBeNull()
    })

    it('stops chaining when history ends', async () => {
      await loaded()
      vi.mocked(recentLogs)
        .mockResolvedValueOnce(page([], 'c1', T[0]))
        .mockResolvedValueOnce(page([], null, T[1]))
      fireEvent.click(screen.getByRole('button', { name: 'Load older' }))
      await waitFor(() => expect(recCalls()).toHaveLength(3))
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Load older' })).toBeNull())
      expect(screen.queryByText(/No matches back to/)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Keep searching' })).toBeNull()
    })
  })
})
