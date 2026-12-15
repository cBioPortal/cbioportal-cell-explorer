import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OntologyLookup from './OntologyLookup'

const searchOntology = vi.hoisted(() => vi.fn())
const getTermDetail = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ searchOntology, getTermDetail }))

const label = (k: string) => (k === 'cell_type' ? 'Cell type' : k)
const detail = (x = {}) => ({
  term_id: 'CL:0000236', label: 'B cell', ontology: 'CL', description: 'A lymphocyte.', synonyms: ['B lymphocyte'],
  deprecated: false, replaced_by: null, parents: [{ term_id: 'CL:0000542', label: 'lymphocyte' }], fields: ['cell_type'],
  term_url: 'https://purl.obolibrary.org/obo/CL_0000236', ...x,
})

beforeEach(() => {
  vi.useFakeTimers()
  searchOntology.mockReset()
  getTermDetail.mockReset()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const type = (v: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: v } })
const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(350) }) }

describe('OntologyLookup', () => {
  it('searches the chosen ontology', async () => {
    searchOntology.mockResolvedValue([])
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b')
    await flush()
    expect(searchOntology).not.toHaveBeenCalled()
    type('b cell')
    await flush()
    expect(searchOntology).toHaveBeenCalledTimes(1)
    expect(searchOntology).toHaveBeenCalledWith('CL', 'b cell')
  })

  it('offers example searches for the ontology and runs one when clicked', async () => {
    searchOntology.mockResolvedValue([])
    render(<OntologyLookup ontology="MmusDv" publisher="OBO Foundry" label={label} />)
    expect(screen.getByText('Try:')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Theiler stage 22' }))
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Theiler stage 22')
    await flush()
    expect(searchOntology).toHaveBeenCalledWith('MmusDv', 'Theiler stage 22')
    expect(screen.queryByText('Try:')).toBeNull()
  })

  it('shows no examples for an ontology without any', () => {
    render(<OntologyLookup ontology="XYZ" publisher="Nobody" label={label} />)
    expect(screen.queryByText('Try:')).toBeNull()
    expect(screen.getByText('Type 2 or more letters')).toBeTruthy()
  })

  it('shows Searching while in flight', async () => {
    searchOntology.mockReturnValue(new Promise(() => {}))
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b cell')
    expect(screen.getByText('Searching…')).toBeTruthy()
    await flush()
    expect(screen.getByText('Searching…')).toBeTruthy()
  })

  it('marks deprecated hits and shows accepted fields', async () => {
    searchOntology.mockResolvedValue([
      { term_id: 'CL:1', label: 'old cell', ontology: 'CL', matched: null, deprecated: true, fields: ['cell_type'] },
    ])
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('old')
    await flush()
    expect(screen.getByText('old cell')).toBeTruthy()
    expect(screen.getByText('deprecated')).toBeTruthy()
    expect(screen.getByText('accepted for Cell type')).toBeTruthy()
  })

  it('term detail shows definition, synonyms and parents', async () => {
    searchOntology.mockResolvedValue([{ term_id: 'CL:0000236', label: 'B cell', ontology: 'CL', matched: null, deprecated: false, fields: ['cell_type'] }])
    getTermDetail.mockResolvedValue(detail())
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b cell')
    await flush()
    fireEvent.click(screen.getByText('B cell'))
    await flush()
    expect(getTermDetail).toHaveBeenCalledWith('CL:0000236')
    expect(screen.getByText('A lymphocyte.')).toBeTruthy()
    expect(screen.getByText('B lymphocyte')).toBeTruthy()
    expect(screen.getByText('lymphocyte')).toBeTruthy()
    expect(screen.getByText('accepted for Cell type')).toBeTruthy()
  })

  it('clicking a parent opens it', async () => {
    searchOntology.mockResolvedValue([{ term_id: 'CL:0000236', label: 'B cell', ontology: 'CL', matched: null, deprecated: false, fields: [] }])
    getTermDetail.mockImplementation((id: string) =>
      Promise.resolve(id === 'CL:0000542' ? detail({ term_id: 'CL:0000542', label: 'lymphocyte', parents: [] }) : detail()))
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b cell')
    await flush()
    fireEvent.click(screen.getByText('B cell'))
    await flush()
    fireEvent.click(screen.getByText('lymphocyte'))
    await flush()
    expect(getTermDetail).toHaveBeenLastCalledWith('CL:0000542')
    expect(screen.getByRole('heading', { name: 'lymphocyte' })).toBeTruthy()
    fireEvent.click(screen.getByText('Back to results'))
    expect(screen.getByText('B cell')).toBeTruthy()
  })

  it('opens a replaced-by term and handles unknown terms', async () => {
    searchOntology.mockResolvedValue([{ term_id: 'CL:1', label: 'old', ontology: 'CL', matched: null, deprecated: true, fields: [] }])
    getTermDetail.mockImplementation((id: string) =>
      id === 'CL:2' ? Promise.resolve(null) : Promise.resolve(detail({ term_id: 'CL:1', label: 'old', deprecated: true, replaced_by: 'CL:2' })))
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('old')
    await flush()
    fireEvent.click(screen.getByText('old'))
    await flush()
    fireEvent.click(screen.getByText('CL:2'))
    await flush()
    expect(screen.getByText('Term not found')).toBeTruthy()
  })

  it('links to the publisher page, hidden without a url', async () => {
    searchOntology.mockResolvedValue([{ term_id: 'CL:0000236', label: 'B cell', ontology: 'CL', matched: null, deprecated: false, fields: [] }])
    getTermDetail.mockResolvedValue(detail())
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b cell')
    await flush()
    fireEvent.click(screen.getByText('B cell'))
    await flush()
    const a = screen.getByRole('link', { name: 'Open on OBO Foundry' })
    expect(a.getAttribute('href')).toBe('https://purl.obolibrary.org/obo/CL_0000236')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noreferrer')
    cleanup()
    getTermDetail.mockResolvedValue(detail({ term_url: null }))
    render(<OntologyLookup ontology="CL" publisher="OBO Foundry" label={label} />)
    type('b cell')
    await flush()
    fireEvent.click(screen.getByText('B cell'))
    await flush()
    expect(screen.queryByRole('link', { name: /Open on/ })).toBeNull()
  })
})
