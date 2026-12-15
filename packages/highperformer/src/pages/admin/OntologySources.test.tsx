import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminOntology from './AdminOntology'
import type { ReferenceField, ReferenceSource } from './ontologyApi'
import { AdminDataContext, type AdminData } from './useAdminData'

const getReference = vi.hoisted(() => vi.fn())
const getTermLabel = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({
  getReference, getTermLabel,
  termSearch: vi.fn(), searchAnyTerms: vi.fn(), getCoverage: vi.fn(() => Promise.resolve([])),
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

const src = (name: string, x: Partial<ReferenceSource> = {}): ReferenceSource => ({
  name, kind: 'ontology', organism: null, full_name: `${name} full`, publisher: 'OBO Foundry',
  version: '2025-01-01', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/',
  download_url: `https://purl.obolibrary.org/obo/${name.toLowerCase()}.json`, download_sha256: 'abc123',
  built: '2026-12-10', term_count: 1234, term_url: null, fields: [], mappings: { confirmed: 5, suggested: 2 }, releases: [],
  ...x,
})
const sources: ReferenceSource[] = [
  src('CL', {
    full_name: 'Cell Ontology', fields: ['cell_type'], term_count: 3000,
    releases: [
      { version: '2025-01-01', active: true, confirmed: 5, suggested: 2 },
      { version: '2024-05-01', active: false, confirmed: 3, suggested: 1 },
    ],
  }),
  src('PATO', { full_name: 'Phenotype and Trait Ontology', fields: ['sex', 'disease'], licence: 'www.example.org/licence/pato', licence_url: null }),
  src('GENCODE human', { kind: 'genes', term_count: 62000, full_name: 'GENCODE human genes', publisher: 'GENCODE', download_url: 'https://ftp.ebi.ac.uk/gencode.gtf.gz' }),
  src('NCBITaxon', {
    kind: 'builtin', term_count: 2, version: null, licence: null, licence_url: null, download_url: null,
    download_sha256: null, built: null, publisher: 'NCBI', full_name: 'NCBI Taxonomy',
  }),
]
const fields: ReferenceField[] = [
  { field: 'cell_type', ontologies: ['CL'], root: 'CL:0000000', only: [], extra: [], placeholders: ['unknown'] },
  { field: 'sex', ontologies: ['PATO'], root: null, only: ['PATO:0000383'], extra: [], placeholders: [] },
  { field: 'disease', ontologies: ['MONDO'], root: null, only: [], extra: ['PATO:0000461'], placeholders: [] },
]
const labelled = [
  { key: 'cell_type', label: 'Cell type' }, { key: 'sex', label: 'Sex' }, { key: 'disease', label: 'Disease' },
]

const renderAt = (url = '/admin/ontology?tab=sources') =>
  render(
    <AdminDataContext.Provider value={{ datasets: [], fields: labelled } as unknown as AdminData}>
      <MemoryRouter initialEntries={[url]}>
        <AdminOntology />
      </MemoryRouter>
    </AdminDataContext.Provider>,
  )
const rowOf = (key: string) => document.querySelector(`tr[data-row-key="${key}"]`) as HTMLElement

beforeEach(() => {
  getReference.mockReset()
  getReference.mockResolvedValue({ sources, fields })
  getTermLabel.mockReset()
  getTermLabel.mockResolvedValue('cell')
})

describe('OntologySources', () => {
  it('tab is linkable', async () => {
    renderAt()
    expect(screen.getByRole('tab', { name: 'Sources', selected: true })).toBeTruthy()
    await screen.findByText('Cell Ontology')
  })

  it('lists every source with version and counts', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    const cl = rowOf('CL')
    expect(within(cl).getByText('Cell type')).toBeTruthy()
    expect(within(cl).getByText('2025-01-01')).toBeTruthy()
    expect(within(cl).getByText('3,000 terms')).toBeTruthy()
    expect(within(cl).getByText('5')).toBeTruthy()
    expect(within(cl).getByText('2 suggested')).toBeTruthy()
    expect(within(cl).getByRole('link', { name: 'purl.obolibrary.org' })).toBeTruthy()
    expect(within(rowOf('PATO')).getByText('Sex, Disease (normal only)')).toBeTruthy()
    expect(within(rowOf('GENCODE human')).getByText('62,000 genes')).toBeTruthy()
  })

  it('NCBITaxon shows built in', async () => {
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    expect(within(rowOf('NCBITaxon')).getByText('2 terms, built in')).toBeTruthy()
  })

  it('row opens the drawer with provenance and licence', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('CL'))
    const dlg = await screen.findByRole('dialog')
    const lic = within(dlg).getByRole('link', { name: 'CC BY 4.0' })
    expect(lic.getAttribute('href')).toBe('https://creativecommons.org/licenses/by/4.0/')
    expect(within(dlg).getByText('https://purl.obolibrary.org/obo/cl.json')).toBeTruthy()
    expect(within(dlg).getByText('abc123')).toBeTruthy()
    expect(within(dlg).getByText('2026-12-10')).toBeTruthy()
    await waitFor(() => expect(within(dlg).getByText(/cell \(CL:0000000\)/)).toBeTruthy())
    expect(getTermLabel).toHaveBeenCalledWith('CL:0000000')
    expect(within(dlg).getByText(/unknown/)).toBeTruthy()
  })

  it('shows a URL licence as its host and path, and Not stated when null', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('PATO'))
    let dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('www.example.org/licence/pato')).toBeTruthy()
    expect(within(dlg).getByText(/PATO:0000383/)).toBeTruthy()
    expect(within(dlg).getByText(/PATO:0000461/)).toBeTruthy()
    cleanup()
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    fireEvent.click(rowOf('NCBITaxon'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('Not stated')).toBeTruthy()
  })

  it('offers a term lookup on ontology rows only', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('CL'))
    let dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByRole('textbox')).toBeTruthy()
    cleanup()
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('GENCODE human'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).queryByRole('textbox')).toBeNull()
    cleanup()
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    fireEvent.click(rowOf('NCBITaxon'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).queryByRole('textbox')).toBeNull()
  })

  it('drawer lists older releases still in use', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('CL'))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText(/2024-05-01/)).toBeTruthy()
    expect(within(dlg).getByText(/used by 3 confirmed, 1 suggested mappings/)).toBeTruthy()
  })

  it('shows an error when loading fails', async () => {
    getReference.mockRejectedValue(new Error('boom'))
    renderAt()
    expect(await screen.findByText('boom')).toBeTruthy()
  })
})
