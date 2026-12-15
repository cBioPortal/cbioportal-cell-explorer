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
  it('opens on Search', () => {
    renderAt('/admin/ontology')
    expect(screen.getByRole('tab', { name: 'Search', selected: true })).toBeTruthy()
    expect(screen.getByText(/Add a term/)).toBeTruthy()
  })

  it('opens the tab named in the URL', () => {
    renderAt('/admin/ontology?tab=coverage')
    expect(screen.getByRole('tab', { name: 'Coverage', selected: true })).toBeTruthy()
  })

  it('switches tabs', () => {
    renderAt('/admin/ontology')
    fireEvent.click(screen.getByRole('tab', { name: 'Coverage' }))
    expect(screen.getByRole('tab', { name: 'Coverage', selected: true })).toBeTruthy()
  })

  it('switching tabs keeps the search terms', () => {
    render(
      <MemoryRouter initialEntries={['/admin/ontology?term=CL:1&term=CL:2']}>
        <AdminOntology />
        <Where />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Coverage' }))
    expect(screen.getByTestId('where').textContent).toContain('term=CL%3A1&term=CL%3A2')
    expect(screen.getByTestId('where').textContent).toContain('tab=coverage')
  })
})
