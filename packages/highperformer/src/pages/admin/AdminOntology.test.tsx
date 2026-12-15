import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import AdminOntology from './AdminOntology'

vi.mock('./ontologyApi', () => ({
  termSearch: vi.fn(() => Promise.resolve({ terms: [], datasets: [] })),
  searchAnyTerms: vi.fn(),
  getCoverage: vi.fn(() => Promise.resolve([])),
  getReference: vi.fn(() => Promise.resolve({ sources: [], fields: [] })),
  getTermLabel: vi.fn(() => Promise.resolve(null)),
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

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.search}</div>
}

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AdminOntology />
    </MemoryRouter>,
  )

describe('AdminOntology', () => {
  it('has Datasets then Sources, and opens on Datasets', () => {
    renderAt('/admin/ontology')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Datasets', 'Sources'])
    expect(screen.getByRole('tab', { name: 'Datasets', selected: true })).toBeTruthy()
    expect(screen.getByText(/Add a term/)).toBeTruthy()
    expect(screen.getByText("Our datasets' ontology mapping, and the reference ontologies it uses.")).toBeTruthy()
  })

  it.each(['search', 'coverage', 'bogus'])('?tab=%s opens Datasets', (tab) => {
    renderAt(`/admin/ontology?tab=${tab}`)
    expect(screen.getByRole('tab', { name: 'Datasets', selected: true })).toBeTruthy()
  })

  it('opens Sources from the URL and switches tabs', () => {
    renderAt('/admin/ontology?tab=sources')
    expect(screen.getByRole('tab', { name: 'Sources', selected: true })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Datasets' }))
    expect(screen.getByRole('tab', { name: 'Datasets', selected: true })).toBeTruthy()
  })

  it('switching tabs keeps the search terms', () => {
    render(
      <MemoryRouter initialEntries={['/admin/ontology?term=CL:1&term=CL:2']}>
        <AdminOntology />
        <Where />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Sources' }))
    expect(screen.getByTestId('where').textContent).toContain('term=CL%3A1&term=CL%3A2')
    expect(screen.getByTestId('where').textContent).toContain('tab=sources')
  })
})
