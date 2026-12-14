import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getProfileHistory, type ProfileSession } from '@cbioportal-cell-explorer/profiler'
import PerformanceTab, { sessionIsFor } from './tabs/PerformanceTab'
import type { AdminStore } from './storesApi'
import type { AdminDataset } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  // jsdom can't measure SVG text; the charts' axis labels ask.
  ;(SVGElement.prototype as unknown as { getComputedTextLength: () => number }).getComputedTextLength = () => 0
})

const STORAGE_KEY = 'czl:profileHistory'
const dataset = { slug: 'alpha', path: 'scma/alpha.zarr', name: 'Alpha' } as unknown as AdminDataset

const adminStore = { id: 's', path: 'scma/alpha.zarr', is_active: true } as AdminStore
const entry = { id: 1, method: 'obsColumn', key: 'obsColumn:cell_type', cacheHit: false, startTime: 0, duration: 120, fetches: { requests: 4, bytes: 2048 } }
const session = (url: string, timestamp: number): ProfileSession => ({ url, timestamp, nObs: 100, nVar: 50, entries: [entry] })

const older = session('https://cdn.example/scma/alpha.zarr', 1_000)
const newer = session('http://localhost:8002/scma/alpha.zarr/', 2_000)
const other = session('https://cdn.example/scma/beta.zarr', 3_000)

function store(sessions: ProfileSession[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
}
const rows = () => within(screen.getByTestId('performance-tab')).getAllByRole('row').filter((r) => r.querySelector('td'))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('sessionIsFor', () => {
  it('matches the dataset’s store wherever it was served from', () => {
    expect(sessionIsFor(older, 'scma/alpha.zarr')).toBe(true)
    expect(sessionIsFor(newer, 'scma/alpha.zarr')).toBe(true)
    expect(sessionIsFor(other, 'scma/alpha.zarr')).toBe(false)
    expect(sessionIsFor(session('https://cdn.example/scma/beta-alpha.zarr', 1), 'alpha.zarr')).toBe(false)
    expect(sessionIsFor(session('not a url', 1), 'alpha.zarr')).toBe(false)
  })
})

describe('PerformanceTab', () => {
  it('follows the selected store', () => {
    store([older, newer, other])
    render(<PerformanceTab dataset={dataset} store={{ ...adminStore, path: 'scma/beta.zarr' }} />)
    expect(rows()).toHaveLength(1)
  })

  it('lists only this dataset’s sessions', () => {
    store([older, newer, other])
    render(<PerformanceTab dataset={dataset} store={adminStore} />)
    expect(rows()).toHaveLength(2)
    expect(screen.queryByText('cdn.example')).toBeTruthy()
    expect(screen.getByText('localhost:8002')).toBeTruthy()
  })

  it('explains how to record a session, with a link to the viewer with profiling on', () => {
    store([other])
    render(<PerformanceTab dataset={dataset} store={adminStore} />)
    expect(screen.getByText(/No sessions saved for this dataset in this browser/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open in viewer with profiling/ }).getAttribute('href')).toBe(
      '/view?dataset=alpha&profile=1',
    )
  })

  it('deletes the session on the row clicked, whatever the sort order', () => {
    // Stored oldest first, shown newest first: the row position is not the stored position.
    store([older, newer, other])
    render(<PerformanceTab dataset={dataset} store={adminStore} />)
    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Delete session' }))
    expect(getProfileHistory().map((s) => s.timestamp)).toEqual([1_000, 3_000])
  })

  it('clears only this dataset’s sessions', async () => {
    store([older, newer, other])
    render(<PerformanceTab dataset={dataset} store={adminStore} />)
    fireEvent.click(screen.getByRole('button', { name: /Clear/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }))
    expect(getProfileHistory()).toEqual([other])
    expect(screen.getByText(/No sessions saved for this dataset/)).toBeTruthy()
  })
})
