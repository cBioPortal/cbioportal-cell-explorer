import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import AdminOntologyMapping from './AdminOntologyMapping'
import AdminReferenceData from './AdminReferenceData'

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

const renderAt = (url: string, page: React.ReactNode) =>
  render(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>)

describe('AdminOntologyMapping', () => {
  it('is titled Ontology mapping and shows the datasets, with no tabs', () => {
    renderAt('/admin/ontology-mapping', <AdminOntologyMapping />)
    expect(screen.getByRole('heading', { name: 'Ontology mapping' })).toBeTruthy()
    expect(screen.getByText("How each dataset's values map to ontology terms.")).toBeTruthy()
    expect(screen.getByText(/Add a term/)).toBeTruthy()
    expect(screen.queryByRole('tab')).toBeNull()
  })
})

describe('AdminReferenceData', () => {
  it('is titled Reference data, with no tabs', () => {
    renderAt('/admin/reference-data', <AdminReferenceData />)
    expect(screen.getByRole('heading', { name: 'Reference data' })).toBeTruthy()
    expect(screen.getByText('The ontology and gene list versions Cell Explorer maps against.')).toBeTruthy()
    expect(screen.queryByRole('tab')).toBeNull()
  })
})
