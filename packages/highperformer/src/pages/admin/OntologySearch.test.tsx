import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import OntologySearch from './OntologySearch'

const termSearch = vi.hoisted(() => vi.fn())
const searchAnyTerms = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ termSearch, searchAnyTerms }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const MAC = 'CL:0000235'
const NB = 'MONDO:0005072'

const response = {
  terms: [{ term_id: MAC, label: 'macrophage' }, { term_id: NB, label: 'neuroblastoma' }],
  datasets: [
    {
      slug: 'all', name: 'All Cells', collection: 'HTAN CHOP', is_public: true, primary_status: 'primary',
      derived_from: [], level: 'harmonised',
      per_term: {
        [MAC]: { cells: 14344, values: ['Macrophage'], suggested: false },
        [NB]: { cells: 372619, values: ['Neuroblastoma'], suggested: false },
      },
    },
    {
      slug: 'mac', name: 'Macrophages', collection: 'HTAN CHOP', is_public: true, primary_status: 'derived',
      derived_from: ['all'], level: 'described',
      per_term: {
        [MAC]: { cells: 212, values: ['Macrophage', 'Mac_C1QC', 'Mac_SPP1', 'Mac_X'], suggested: true },
        [NB]: { cells: null, values: [], suggested: false },
      },
    },
  ],
}

beforeEach(() => {
  termSearch.mockReset()
  searchAnyTerms.mockReset()
  termSearch.mockResolvedValue(response)
  searchAnyTerms.mockResolvedValue([{ term_id: MAC, label: 'macrophage', ontology: 'CL', matched: null }])
})

function renderSearch(url = '/admin/ontology') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <OntologySearch />
    </MemoryRouter>,
  )
}

const box = () => screen.getByRole('combobox')

describe('OntologySearch', () => {
  it('searches when a term is picked', async () => {
    termSearch.mockResolvedValue({ ...response, terms: [response.terms[0]] })
    renderSearch()
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'macro' } })
    const opt = await screen.findByText('CL:0000235 — macrophage')
    expect(searchAnyTerms).toHaveBeenCalledWith('macro')
    fireEvent.click(opt)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], false))
    expect(await screen.findByText('2 datasets have this term')).toBeTruthy()
  })

  it('shows cells per term', async () => {
    renderSearch(`/admin/ontology?term=${MAC}&term=${NB}`)
    expect(await screen.findByText('2 datasets have both terms')).toBeTruthy()
    const row = screen.getByText('All Cells').closest('tr') as HTMLElement
    expect(within(row).getByText('14,344')).toBeTruthy()
    expect(within(row).getByText('372,619')).toBeTruthy()
    expect(within(row).getByText('Harmonised')).toBeTruthy()
    const link = screen.getByText('All Cells').closest('a')
    expect(link?.getAttribute('href')).toBe('/admin/datasets/all?tab=ontology')
    const derived = screen.getByText('Macrophages').closest('tr') as HTMLElement
    expect(within(derived).getByText('derived from All Cells')).toBeTruthy()
    expect(within(derived).getByText('—')).toBeTruthy()
    expect(within(derived).getByText('+1 more')).toBeTruthy()
    expect(within(derived).getByText('incl. suggestions')).toBeTruthy()
  })

  it('hide derived filters rows', async () => {
    renderSearch(`/admin/ontology?term=${MAC}&term=${NB}`)
    await screen.findByText('Macrophages')
    fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
    await waitFor(() => expect(screen.queryByText('Macrophages')).toBeNull())
    expect(screen.getByText('All Cells')).toBeTruthy()
    expect(screen.getByText('1 dataset has both terms')).toBeTruthy()
  })

  it('include suggestions refetches', async () => {
    renderSearch(`/admin/ontology?term=${MAC}`)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], false))
    fireEvent.click(screen.getByRole('switch', { name: 'Include suggestions' }))
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], true))
  })

  it('terms come from the URL', async () => {
    renderSearch(`/admin/ontology?term=${MAC}&term=${NB}`)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC, NB], false))
    expect(await screen.findByText('macrophage', { selector: '.ant-tag *, .ant-tag' })).toBeTruthy()
    expect(screen.getAllByText('neuroblastoma').length).toBeGreaterThan(0)
  })

  it('empty state links to coverage', async () => {
    termSearch.mockResolvedValue({ terms: response.terms, datasets: [] })
    renderSearch(`/admin/ontology?term=${MAC}`)
    expect(await screen.findByText('No dataset has a confirmed mapping to these terms.')).toBeTruthy()
    const link = screen.getByText(/See which datasets still need mapping/).closest('a')
    expect(link?.getAttribute('href')).toBe('/admin/ontology?tab=coverage')
  })
})
