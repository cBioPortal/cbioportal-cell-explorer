import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import DatasetDetailsCard from './DatasetDetailsCard'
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
afterEach(cleanup)

const ds = (o: Partial<AdminDataset> = {}) =>
  ({ id: 'i', slug: 'alpha', name: 'Alpha', collection_id: 'c1', description: 'Tumour cells from 30 patients.', ...o }) as unknown as AdminDataset

function renderCard(d: AdminDataset) {
  render(
    <MemoryRouter>
      <AdminDataContext.Provider
        value={{ saving: new Set<string>(), setSaving: () => {}, replaceDataset: () => {}, collections: [{ id: 'c1', name: 'Coll One', slug: 'coll-one' }] } as unknown as AdminData}
      >
        <DatasetDetailsCard dataset={d} />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
  return screen.getByTestId('dataset-details')
}

describe('DatasetDetailsCard', () => {
  it('shows the collection link, slug and description', () => {
    const card = renderCard(ds())
    expect(within(card).getByText('Details')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'Coll One' }).getAttribute('href')).toBe('/admin/collections/coll-one')
    expect(within(card).getByText('alpha')).toBeTruthy()
    expect(within(card).getByText('Tumour cells from 30 patients.')).toBeTruthy()
  })

  it('Edit opens the Edit dataset dialog', async () => {
    const card = renderCard(ds())
    fireEvent.click(within(card).getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('dialog', { name: 'Edit dataset' })).toBeTruthy()
  })

  it('no description offers to add one', async () => {
    const card = renderCard(ds({ description: null }))
    fireEvent.click(within(card).getByRole('button', { name: 'Add one' }))
    expect(await screen.findByRole('dialog', { name: 'Edit dataset' })).toBeTruthy()
  })

  it('no collection says so', () => {
    const card = renderCard(ds({ collection_id: null }))
    expect(within(card).getByText('No collection')).toBeTruthy()
  })
})
