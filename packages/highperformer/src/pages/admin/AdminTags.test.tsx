import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const getMock = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ api: { GET: getMock } }))

import AdminTags from './AdminTags'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

beforeEach(() => getMock.mockReset())
afterEach(cleanup)

const facets = [
  { key: 'tissue', label: 'Tissue', order: 1, columns: ['tissue', 'organ'] },
]

const datasets = [
  { slug: 'alpha', name: 'Alpha', metadata: { obs_columns: [{ name: 'organ', dtype: 'categorical' }, { name: 'weird', dtype: 'string' }] } },
  { slug: 'beta', name: 'Beta', metadata: null },
] as unknown as AdminDataset[]

function renderPage() {
  const value = { status: 'ready', datasets, collections: [], datasources: [], facets } as AdminData
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <AdminTags />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

describe('AdminTags', () => {
  it('counts datasets per candidate column', async () => {
    getMock.mockResolvedValue({ data: { columns: [] } })
    renderPage()
    expect(screen.getByText('Tissue')).toBeTruthy()
    expect(screen.getByText('organ: 1 dataset')).toBeTruthy()
    expect(screen.getByText('tissue: 0 datasets')).toBeTruthy()
    await waitFor(() => expect(getMock).toHaveBeenCalled())
  })

  it('expands an unused column to dataset links', async () => {
    getMock.mockResolvedValue({ data: { columns: [{ name: 'weird', dataset_count: 1 }] } })
    renderPage()
    await screen.findByText('weird')
    fireEvent.click(screen.getByRole('button', { name: /expand row/i }))
    const link = await screen.findByRole('link', { name: 'Alpha' })
    expect(link.getAttribute('href')).toBe('/admin/datasets/alpha?tab=tags')
  })

  it('shows an error when the fetch fails', async () => {
    getMock.mockResolvedValue({ error: 'x' })
    renderPage()
    expect(await screen.findByText(/Could not load unused columns/)).toBeTruthy()
  })
})
