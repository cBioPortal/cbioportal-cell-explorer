import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import FilterPicker from './FilterPicker'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, FacetDefinition } from './types'

// The result comes from a plain function: a vi.fn() wrapping a rejected promise leaves a derived rejection unhandled.
const save = vi.hoisted(() => ({
  impl: (() => Promise.resolve(undefined)) as () => Promise<unknown>,
}))
const saveFacetColumns = vi.hoisted(() => vi.fn())
vi.mock('./saveFacetColumns', () => ({
  saveFacetColumns: (...args: unknown[]) => {
    saveFacetColumns(...args)
    return save.impl()
  },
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
beforeEach(() => saveFacetColumns.mockReset())

const facets: FacetDefinition[] = [
  { key: 'tissue', label: 'Tissue', order: 1, canonical: 'tissue', suggested: ['organ'] },
  { key: 'cell_type', label: 'Cell type', order: 2, canonical: 'cell_type', suggested: ['author_cell_type'] },
  { key: 'disease', label: 'Disease', order: 3, canonical: 'disease', suggested: [] },
  { key: 'assay', label: 'Assay', order: 4, canonical: 'assay', suggested: [] },
]
const cellType = facets[1]

const col = (name: string, facet?: string, extra: object = {}) => ({
  name, dtype: 'categorical', cardinality: 5, values: ['a', 'b', 'c', 'd', 'e'], facet, ...extra,
})

function ds(facet_columns: Record<string, string | null>, columns: object[]): AdminDataset {
  return { id: 'i', slug: 'alpha', facet_columns, metadata: { obs_columns: columns } } as unknown as AdminDataset
}
const baseCols = [
  col('tissue', 'tissue'),
  col('cell_type', 'cell_type'),
  col('author_cell_type'),
  col('free_text', undefined, { dtype: 'string', values: null, cardinality: 9000 }),
]

function renderPicker(dataset: AdminDataset, facet = cellType) {
  const replaceDataset = vi.fn()
  const value = { status: 'ready', datasets: [dataset], collections: [], datasources: [], facets, replaceDataset } as AdminData
  render(
    <AdminDataContext.Provider value={value}>
      <FilterPicker dataset={dataset} facet={facet} />
    </AdminDataContext.Provider>,
  )
  return { replaceDataset }
}
const open = (label: string) => fireEvent.mouseDown(screen.getByRole('combobox', { name: `${label} column` }))

describe('FilterPicker', () => {
  it('shows Auto and the column for an auto filter', () => {
    renderPicker(ds({}, baseCols))
    expect(screen.getByText('Auto')).toBeTruthy()
    expect(screen.getByText('cell_type')).toBeTruthy()
  })

  it('saves a chosen column and replaces the dataset', async () => {
    const updated = ds({ cell_type: 'author_cell_type' }, baseCols)
    save.impl = () => Promise.resolve(updated)
    const { replaceDataset } = renderPicker(ds({}, baseCols))
    open('Cell type')
    fireEvent.click(await screen.findByText('author_cell_type'))
    await waitFor(() => expect(replaceDataset).toHaveBeenCalledWith(updated))
    expect(saveFacetColumns).toHaveBeenCalledWith('alpha', { cell_type: 'author_cell_type' })
  })

  it('chooses None as null, keeping other keys', async () => {
    save.impl = () => Promise.resolve(ds({}, baseCols))
    renderPicker(ds({ tissue: 'tissue' }, baseCols), facets[2])
    open('Disease')
    fireEvent.click(await screen.findByText(/block: this dataset gets no Disease filter/))
    await waitFor(() => expect(saveFacetColumns).toHaveBeenCalledWith('alpha', { tissue: 'tissue', disease: null }))
  })

  it('back to auto removes the key', async () => {
    save.impl = () => Promise.resolve(ds({}, baseCols))
    renderPicker(ds({ tissue: 'tissue', disease: null }, baseCols), facets[2])
    fireEvent.click(screen.getByText(/back to auto/))
    await waitFor(() => expect(saveFacetColumns).toHaveBeenCalledWith('alpha', { tissue: 'tissue' }))
  })

  it('Use saves the suggestion for a missing filter', async () => {
    save.impl = () => Promise.resolve(ds({}, baseCols))
    renderPicker(ds({}, [col('tissue', 'tissue'), col('author_cell_type')]))
    expect(screen.getByText(/Suggested:/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use' }))
    await waitFor(() => expect(saveFacetColumns).toHaveBeenCalledWith('alpha', { cell_type: 'author_cell_type' }))
  })

  it('disables a column used by another filter', async () => {
    renderPicker(ds({}, baseCols))
    open('Cell type')
    const note = await screen.findByText(/used by Tissue/)
    expect(note.closest('.ant-select-item-option')?.classList.contains('ant-select-item-option-disabled')).toBe(true)
    expect(screen.queryByText('free_text')).toBeNull()
  })

  it('shows the error and keeps the previous value when saving fails', async () => {
    save.impl = () => Promise.reject(new Error('column not allowed'))
    const { replaceDataset } = renderPicker(ds({}, baseCols))
    open('Cell type')
    fireEvent.click(await screen.findByText('author_cell_type'))
    expect(await screen.findByText('column not allowed')).toBeTruthy()
    expect(replaceDataset).not.toHaveBeenCalled()
    const select = screen.getByRole('combobox', { name: 'Cell type column' }).closest('.ant-select')!
    expect(select.textContent).toContain('Auto')
    expect(select.textContent).not.toContain('author_cell_type')
  })

  it('is disabled with a refresh message when columns are unknown', () => {
    renderPicker({ id: 'i', slug: 'alpha', facet_columns: {}, metadata: null } as unknown as AdminDataset)
    expect(screen.getByText("Refresh this dataset's metadata to choose columns")).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Cell type column' }).hasAttribute('disabled')).toBe(true)
  })

  it('offers back to auto when columns are unknown', async () => {
    save.impl = () => Promise.resolve(ds({}, baseCols))
    renderPicker({ id: 'i', slug: 'alpha', facet_columns: { tissue: null, cell_type: null }, metadata: null } as unknown as AdminDataset)
    const button = screen.getByRole('button', { name: /back to auto/ })
    expect(button.hasAttribute('disabled')).toBe(false)
    fireEvent.click(button)
    await waitFor(() => expect(saveFacetColumns).toHaveBeenCalledWith('alpha', { tissue: null }))
  })

  it('filters options by column name as you type', async () => {
    renderPicker(ds({}, [...baseCols, col('leiden')]))
    open('Cell type')
    expect(await screen.findByText('leiden')).toBeTruthy()
    const input = screen.getByRole('combobox', { name: 'Cell type column' })
    expect(input.hasAttribute('readonly')).toBe(false)
    fireEvent.change(input, { target: { value: 'auth' } })
    await waitFor(() => expect(screen.queryByText('leiden')).toBeNull())
    expect(screen.getByText('author_cell_type', { selector: '.ant-select-item-option *' })).toBeTruthy()
  })

  it('displays a broken mapping to a missing column', () => {
    renderPicker(ds({ cell_type: 'gone' }, baseCols))
    expect(screen.getByText('Broken')).toBeTruthy()
    expect(screen.getByText('gone')).toBeTruthy()
  })

  it('Auto names the canonical column even when another column is set', async () => {
    renderPicker(ds({ cell_type: 'author_cell_type' }, [col('cell_type'), col('author_cell_type', 'cell_type')]))
    open('Cell type')
    expect(await screen.findByText('currently cell_type')).toBeTruthy()
  })

  it('Auto never names a suggestion', async () => {
    renderPicker(ds({}, [col('author_cell_type')]))
    open('Cell type')
    expect(await screen.findByText('nothing matches', { selector: '.ant-select-item-option *' })).toBeTruthy()
    expect(screen.queryByText('currently author_cell_type')).toBeNull()
  })
})
