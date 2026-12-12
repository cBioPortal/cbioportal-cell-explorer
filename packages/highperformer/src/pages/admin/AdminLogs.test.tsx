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
  vi.mocked(listUsers).mockResolvedValue({ users: [{ id: ANN, name: 'Ann Lee' }], total: 1 } as never)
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
  it('renders records newest first with access and app formats', async () => {
    renderPage()
    expect(await screen.findByText('GET /api/datasets/{slug} 200 12 ms')).toBeTruthy()
    expect(screen.getByText('something broke')).toBeTruthy()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).queryByText('GET /api/datasets/{slug} 200 12 ms')).toBeTruthy()
  })

  it('resolves user names and shortens unknown ids', async () => {
    renderPage()
    expect(await screen.findByText('Ann Lee')).toBeTruthy()
    expect(screen.getByText('99999999')).toBeTruthy()
  })

  it('filters call recentLogs with params and reopen the stream', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
    const opens = vi.mocked(openLogStream).mock.calls.length
    await pick('Level', 'ERROR')
    await waitFor(() =>
      expect(vi.mocked(recentLogs).mock.calls.at(-1)![0]).toMatchObject({ level: 'ERROR' }),
    )
    await pick('User', 'Ann Lee')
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
    await screen.findByText('Ann Lee')
    expect(openLogStream).toHaveBeenCalled()
    act(() => onRecord({ t: '2026-12-12T10:00:09Z', lvl: 'INFO', kind: 'app', msg: 'fresh one' }))
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('fresh one')).toBeTruthy()
    close.mockClear()
    fireEvent.click(screen.getByRole('switch', { name: 'Live' }))
    expect(close).toHaveBeenCalled()
  })

  it('stops live mode with a notice when the stream errors', async () => {
    renderPage()
    await screen.findByText('Ann Lee')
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

  it('opens a drawer with JSON, traceback and links', async () => {
    renderPage()
    fireEvent.click(await screen.findByText('GET /api/datasets/{slug} 200 12 ms'))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText(/"route": "\/api\/datasets\/{slug}"/)).toBeTruthy()
    expect(within(dlg).getByRole('link', { name: /Ann Lee/ }).getAttribute('href')).toBe(`/admin/users/${ANN}`)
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
})
