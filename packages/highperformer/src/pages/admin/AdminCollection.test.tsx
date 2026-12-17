import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminCollection from './AdminCollection'
import { deleteCollection, updateCollection } from './collectionsApi'
import type { AdminCollection as Coll, AdminDataset } from './types'
import { AdminDataContext, type AdminData } from './useAdminData'

vi.mock('./collectionsApi', () => ({ createCollection: vi.fn(), updateCollection: vi.fn(), deleteCollection: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const c1 = {
  id: 'c1', name: 'Coll One', slug: 'coll-one', description: 'About it',
  publication_url: 'https://doi.org/10.1/x', publication_citation: 'Someone et al. (2026)',
  license_name: 'CC BY 4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/',
  source_url: null, attribution_note: null,
} as unknown as Coll
const c2 = { id: 'c2', name: 'Empty', slug: 'empty', license_name: null } as unknown as Coll
const ds = (slug: string, collection_id: string | null) =>
  ({ id: slug, slug, name: slug, collection_id, is_public: true, required_roles: [], bindings: [], metadata: null }) as unknown as AdminDataset

let reload = vi.fn(async () => {})

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

function Harness({ initial }: { initial: Partial<AdminData> }) {
  const [value, setValue] = useState<AdminData>({
    status: 'ready',
    datasets: [ds('a', 'c1'), ds('b', 'c1'), ds('c', null)],
    collections: [c1, c2],
    datasources: [{ id: 'src', name: 'Bucket' }],
    fields: [],
    filters: [],
    saving: new Set<string>(),
    setSaving: () => {},
    replaceDataset: () => {},
    ...initial,
    reload: async () => {
      await reload()
      setValue((v) => ({ ...v, collections: v.collections.map((c) => (c.id === 'c1' && renamed ? { ...c, slug: renamed } : c)) }))
    },
  } as unknown as AdminData)
  return (
    <AdminDataContext.Provider value={value}>
      <Routes>
        <Route path="/admin" element={<div>datasets list</div>} />
        <Route path="/admin/collections/:slug" element={<AdminCollection />} />
      </Routes>
      <Where />
    </AdminDataContext.Provider>
  )
}

let renamed: string | null = null

function renderAt(url: string, initial: Partial<AdminData> = {}) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Harness initial={initial} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  reload = vi.fn(async () => {})
  renamed = null
  vi.mocked(deleteCollection).mockReset()
  vi.mocked(updateCollection).mockReset()
})

describe('AdminCollection', () => {
  it("shows the collection's details and its datasets", () => {
    renderAt('/admin/collections/coll-one')
    expect(screen.getByRole('heading', { name: 'Coll One' })).toBeTruthy()
    expect(screen.getByText('coll-one')).toBeTruthy()
    expect(screen.getByText('Datasets (2)')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'a' }).getAttribute('href')).toBe('/admin/datasets/a')
    expect(screen.getByRole('link', { name: 'b' }).getAttribute('href')).toBe('/admin/datasets/b')
    expect(screen.getByRole('link', { name: 'CC BY 4.0' }).getAttribute('href')).toBe('https://creativecommons.org/licenses/by/4.0/')
  })

  it('back link goes to Datasets', () => {
    renderAt('/admin/collections/coll-one')
    expect(screen.getByRole('link', { name: /Datasets/ }).getAttribute('href')).toBe('/admin')
  })

  it('delete is disabled while it has datasets', () => {
    renderAt('/admin/collections/coll-one')
    expect((screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('deleting an empty collection goes back to Datasets', async () => {
    vi.mocked(deleteCollection).mockResolvedValue()
    renderAt('/admin/collections/empty')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const pop = await screen.findByRole('tooltip')
    fireEvent.click(within(pop).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin'))
    expect(deleteCollection).toHaveBeenCalledWith('empty')
    expect(reload).toHaveBeenCalled()
  })

  it('empty collection still offers Add dataset here', async () => {
    renderAt('/admin/collections/empty')
    expect(screen.getByText('Datasets (0)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add dataset here' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add dataset' })
    expect(within(dialog).getByTitle('Empty')).toBeTruthy()
  })

  it('editing the slug moves to the new address', async () => {
    renamed = 'renamed'
    vi.mocked(updateCollection).mockResolvedValue({ ...c1, slug: 'renamed' })
    renderAt('/admin/collections/coll-one')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit collection' })
    fireEvent.change(within(dialog).getByLabelText('Slug'), { target: { value: 'renamed' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin/collections/renamed'))
    expect(screen.queryByText(/No collection/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Coll One' })).toBeTruthy()
  })

  it('never shows "No collection" while moving to a renamed slug', async () => {
    renamed = 'renamed'
    vi.mocked(updateCollection).mockResolvedValue({ ...c1, slug: 'renamed' })
    let flashed = false
    const seen = new MutationObserver(() => { if (document.body.textContent?.includes('No collection')) flashed = true })
    seen.observe(document.body, { childList: true, subtree: true, characterData: true })
    renderAt('/admin/collections/coll-one')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit collection' })
    fireEvent.change(within(dialog).getByLabelText('Slug'), { target: { value: 'renamed' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin/collections/renamed'))
    seen.disconnect()
    expect(flashed).toBe(false)
  })

  it('never shows "No collection" after deleting', async () => {
    vi.mocked(deleteCollection).mockResolvedValue()
    let flashed = false
    const seen = new MutationObserver(() => { if (document.body.textContent?.includes('No collection')) flashed = true })
    seen.observe(document.body, { childList: true, subtree: true, characterData: true })
    renderAt('/admin/collections/empty', {})
    reload = vi.fn(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const pop = await screen.findByRole('tooltip')
    fireEvent.click(within(pop).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin'))
    seen.disconnect()
    expect(flashed).toBe(false)
  })

  it('a cancelled edit is gone when Edit opens again', async () => {
    renderAt('/admin/collections/coll-one')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    let dialog = await screen.findByRole('dialog', { name: 'Edit collection' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Unsaved' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit collection' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    dialog = await screen.findByRole('dialog', { name: 'Edit collection' })
    expect((within(dialog).getByLabelText('Name') as HTMLInputElement).value).toBe('Coll One')
  })

  it('lists its datasets without a fold row', () => {
    renderAt('/admin/collections/coll-one')
    expect(screen.queryByText('2 datasets')).toBeNull()
  })

  it('unknown slug says so', () => {
    renderAt('/admin/collections/nope')
    expect(screen.getByText('No collection nope')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Datasets/ }).getAttribute('href')).toBe('/admin')
  })

  it('waits while admin data loads', () => {
    renderAt('/admin/collections/coll-one', { status: 'loading', collections: [] } as Partial<AdminData>)
    expect(screen.queryByText(/No collection/)).toBeNull()
    expect(document.querySelector('.ant-spin')).toBeTruthy()
  })
})
