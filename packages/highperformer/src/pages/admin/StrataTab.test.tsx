import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { openDatasetStores } from './openDatasetStores'
import StrataTab from './tabs/StrataTab'
import type { AdminDataset, AdminDatasource } from './types'

vi.mock('./openDatasetStores', () => ({
  openDatasetStores: vi.fn(() => Promise.reject(new Error('credential mint failed'))),
}))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const datasource = { id: 'src', name: 'S', base_url: 'https://cdn.example' } as AdminDatasource

function ds(strata: unknown): AdminDataset {
  return {
    id: 'i', slug: 'alpha', path: 'a.zarr', is_public: true, name: 'A',
    metadata: strata === undefined ? null : { obs_columns: [], strata },
  } as unknown as AdminDataset
}

describe('StrataTab', () => {
  it('shows unknown state', () => {
    render(<StrataTab dataset={ds(null)} datasource={datasource} />)
    expect(screen.getByText('Unknown: not harvested yet, or the strata read failed. Run a metadata refresh, then check the server logs.')).toBeTruthy()
  })
  it('shows none state', () => {
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: null, coarse: [] })} datasource={datasource} />)
    expect(screen.getByText('This dataset has no strata tables')).toBeTruthy()
  })
  it('shows summary table', () => {
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: { axes: ['cell_type', 'donor'], n_strata: 42 }, coarse: [{ slug: 'cell_type', axes: ['cell_type'], n_strata: 7 }] })} datasource={datasource} />)
    expect(screen.getByText(/1\.0/)).toBeTruthy()
    expect(screen.getAllByText('atomic').some((e) => e.tagName === 'TD')).toBe(true)
    expect(screen.getByText('42')).toBeTruthy()
    expect(screen.getAllByText('cell_type').filter((e) => e.tagName === 'TD').length).toBe(2)
  })
  it('disables gene lookup for coarse-only', () => {
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: null, coarse: [{ slug: 'cell_type', axes: ['cell_type'], n_strata: 7 }] })} datasource={datasource} />)
    expect(screen.getByText('Gene lookup needs the atomic table')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Look up gene' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('shows open error and keeps summary', async () => {
    render(<StrataTab dataset={ds({ schema_version: '1.0', atomic: { axes: ['a'], n_strata: 42 }, coarse: [] })} datasource={datasource} />)
    fireEvent.click(screen.getByRole('button', { name: 'Load group sizes' }))
    await waitFor(() => expect(screen.getByText(/credential mint failed/)).toBeTruthy())
    expect(screen.getByText('42')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Load group sizes' })).toBeNull()
  })

  const mockStores = () => ({
    strata: {
      readStrataCounts: vi.fn().mockResolvedValue({ axes: ['a'], stratumKeys: [['B'], ['T']], nCells: new Int32Array([50, 3]) }),
    },
    adata: {},
  })
  const strataSummary = { schema_version: '1.0', atomic: { axes: ['a'], n_strata: 2 }, coarse: [] }

  it('completes a panel action under StrictMode', async () => {
    vi.mocked(openDatasetStores).mockResolvedValueOnce(mockStores() as never)
    render(<StrictMode><StrataTab dataset={ds(strataSummary)} datasource={datasource} /></StrictMode>)
    fireEvent.click(screen.getByRole('button', { name: 'Load group sizes' }))
    await waitFor(() => expect(screen.getByText('B')).toBeTruthy())
    expect(screen.getByText('T')).toBeTruthy()
  })

  it('retries after a failed open', async () => {
    vi.mocked(openDatasetStores)
      .mockRejectedValueOnce(new Error('credential mint failed'))
      .mockResolvedValueOnce(mockStores() as never)
    render(<StrataTab dataset={ds(strataSummary)} datasource={datasource} />)
    fireEvent.click(screen.getByRole('button', { name: 'Load group sizes' }))
    await waitFor(() => expect(screen.getByText(/credential mint failed/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    fireEvent.click(screen.getByRole('button', { name: 'Load group sizes' }))
    await waitFor(() => expect(screen.getByText('B')).toBeTruthy())
  })

  it('clears loaded group sizes when the table selection changes', async () => {
    vi.mocked(openDatasetStores).mockResolvedValueOnce(mockStores() as never)
    const two = { schema_version: '1.0', atomic: { axes: ['a'], n_strata: 2 }, coarse: [{ slug: 'coarse1', axes: ['a'], n_strata: 1 }] }
    render(<StrataTab dataset={ds(two)} datasource={datasource} />)
    fireEvent.click(screen.getByRole('button', { name: 'Load group sizes' }))
    await waitFor(() => expect(screen.getByText('B')).toBeTruthy())
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Group sizes table' }))
    fireEvent.click(await screen.findByTitle('coarse1'))
    await waitFor(() => expect(screen.queryByText('B')).toBeNull())
  })
})
