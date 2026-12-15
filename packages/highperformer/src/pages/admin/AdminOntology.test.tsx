import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import AdminOntology from './AdminOntology'

vi.mock('./ontologyApi', () => ({ termSearch: vi.fn(), searchAnyTerms: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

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
})
