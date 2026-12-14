import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import AdminCollections from './AdminCollections'
import { createCollection, deleteCollection } from './collectionsApi'
import type { AdminCollection, AdminDataset } from './types'
import { AdminDataContext, type AdminData } from './useAdminData'

vi.mock('./collectionsApi', () => ({ createCollection: vi.fn(), updateCollection: vi.fn(), deleteCollection: vi.fn() }))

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

afterEach(cleanup)

const reload = vi.fn(async () => {})
const coll = (id: string, name: string, slug: string) => ({ id, name, slug, license_name: null }) as unknown as AdminCollection
const ds = (slug: string, collection_id: string | null) => ({ id: slug, slug, name: slug, collection_id }) as AdminDataset

function renderPage() {
  const value = {
    status: 'ready',
    reload,
    datasets: [ds('a', 'c1'), ds('b', 'c1'), ds('c', null)],
    collections: [coll('c1', 'Coll One', 'coll-one'), coll('c2', 'Empty', 'empty')],
    datasources: [],
  } as unknown as AdminData
  render(
    <MemoryRouter initialEntries={['/admin/collections']}>
      <AdminDataContext.Provider value={value}>
        <AdminCollections />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement

describe('AdminCollections', () => {
  it('lists collections with their dataset counts', () => {
    renderPage()
    expect(within(rowOf('Coll One')).getByText('2')).toBeTruthy()
    expect(within(rowOf('Empty')).getByText('0')).toBeTruthy()
  })

  it('adds a collection with a derived slug', async () => {
    vi.mocked(createCollection).mockResolvedValue(coll('c3', 'New Pub', 'new-pub'))
    reload.mockClear()
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add collection' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'New Pub' } })
    expect((within(dialog).getByLabelText('Slug') as HTMLInputElement).value).toBe('new-pub')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(createCollection).toHaveBeenCalledWith({
        name: 'New Pub',
        slug: 'new-pub',
        description: null,
        publication_url: null,
        publication_citation: null,
        license_name: null,
        license_url: null,
        source_url: null,
        attribution_note: null,
      }),
    )
    await waitFor(() => expect(reload).toHaveBeenCalled())
  })

  it("refuses a slug that links can't carry", async () => {
    vi.mocked(createCollection).mockClear()
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add collection' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'New Pub' } })
    fireEvent.change(within(dialog).getByLabelText('Slug'), { target: { value: 'new/pub' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByText('Use lowercase letters, numbers, dashes and underscores.')).toBeTruthy()
    expect(createCollection).not.toHaveBeenCalled()
  })

  it('only empty collections can be deleted', async () => {
    vi.mocked(deleteCollection).mockResolvedValue(undefined)
    renderPage()
    const full = within(rowOf('Coll One')).getByRole('button', { name: 'Delete' }) as HTMLButtonElement
    expect(full.disabled).toBe(true)
    fireEvent.mouseOver(full.parentElement!)
    expect(await screen.findByText('Move its datasets out first')).toBeTruthy()
    fireEvent.click(within(rowOf('Empty')).getByRole('button', { name: 'Delete' }))
    const pop = await waitFor(() => {
      const el = document.querySelector('.ant-popconfirm') as HTMLElement | null
      if (!el) throw new Error('no confirm')
      return el
    })
    fireEvent.click(within(pop).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteCollection).toHaveBeenCalledWith('empty'))
  })
})
