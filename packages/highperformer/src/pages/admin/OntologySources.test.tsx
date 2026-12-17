import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminReferenceData from './AdminReferenceData'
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
  src('PATO', { full_name: 'Phenotype and Trait Ontology', fields: ['disease', 'sex'], licence: 'www.example.org/licence/pato', licence_url: null }),
  src('MONDO', { full_name: 'Mondo Disease Ontology', fields: ['disease'] }),
  src('HsapDv', { full_name: 'Human Developmental Stages', fields: ['development_stage'], download_url: 'www.example.org/hsapdv.json' }),
  src('GENCODE', {
    kind: 'genes', organism: 'human', term_count: 62000, full_name: 'GENCODE human genes', publisher: 'GENCODE',
    download_url: 'https://ftp.ebi.ac.uk/gencode.gtf.gz', fields: [],
  }),
  src('GENCODE', {
    kind: 'genes', organism: 'mouse', term_count: 56000, full_name: 'GENCODE mouse genes', publisher: 'GENCODE',
    download_url: 'https://ftp.ebi.ac.uk/gencode-mouse.gtf.gz', fields: [],
  }),
  src('NCBITaxon', {
    kind: 'builtin', term_count: 2, version: null, licence: null, licence_url: null, download_url: null,
    download_sha256: null, built: null, publisher: 'NCBI', full_name: 'NCBI Taxonomy', fields: ['organism'],
  }),
]
const fields: ReferenceField[] = [
  { field: 'cell_type', ontologies: ['CL'], root: 'CL:0000000', only: [], extra: [], placeholders: ['unknown'] },
  { field: 'disease', ontologies: ['MONDO', 'PATO'], root: 'MONDO:0000001', only: [], extra: ['PATO:0000461'], placeholders: [] },
  { field: 'organism', ontologies: [], root: null, only: ['NCBITaxon:9606', 'NCBITaxon:10090'], extra: [], placeholders: [] },
  { field: 'sex', ontologies: ['PATO'], root: null, only: ['PATO:0000383', 'PATO:0000384'], extra: [], placeholders: [] },
  { field: 'development_stage', ontologies: ['HsapDv', 'MmusDv'], root: null, only: [], extra: [], placeholders: [] },
]
const labelled = [
  { key: 'cell_type', label: 'Cell type' }, { key: 'sex', label: 'Sex' }, { key: 'disease', label: 'Disease' },
  { key: 'organism', label: 'Organism' }, { key: 'development_stage', label: 'Development stage' },
]

const renderAt = (url = '/admin/reference-data') =>
  render(
    <AdminDataContext.Provider value={{ datasets: [], fields: labelled } as unknown as AdminData}>
      <MemoryRouter initialEntries={[url]}>
        <AdminReferenceData />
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
  it('opens on the Reference data page', async () => {
    renderAt()
    expect(screen.getByRole('heading', { name: 'Reference data' })).toBeTruthy()
    await screen.findByText('Cell Ontology')
  })

  it('opens the source named in ?source=', async () => {
    renderAt('/admin/reference-data?source=CL')
    expect(await screen.findByText('CL: Cell Ontology')).toBeTruthy()
  })

  it('lists every source with version and counts', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    const cl = rowOf('ontology/CL/')
    expect(within(cl).getByText('Cell type')).toBeTruthy()
    expect(within(cl).getByText('2025-01-01')).toBeTruthy()
    expect(within(cl).getByText('3,000 terms')).toBeTruthy()
    expect(within(cl).getByText('5')).toBeTruthy()
    expect(within(cl).getByText('2 suggested')).toBeTruthy()
    expect(within(cl).getByRole('link', { name: 'OBO Foundry' })).toBeTruthy()
    expect(within(rowOf('ontology/PATO/')).getByText('Sex, Disease (normal only)')).toBeTruthy()
    expect(within(rowOf('ontology/MONDO/')).getByText('Disease')).toBeTruthy()
    expect(within(rowOf('ontology/HsapDv/')).getByText('Development stage')).toBeTruthy()
    expect(within(rowOf('genes/GENCODE/human')).getByText('Gene IDs')).toBeTruthy()
    expect(within(rowOf('genes/GENCODE/mouse')).getByText('56,000 genes')).toBeTruthy()
    expect(within(rowOf('genes/GENCODE/human')).getByText('62,000 genes')).toBeTruthy()
  })

  it('each row shows brief examples under Used for', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    expect(within(rowOf('ontology/CL/')).getByText('e.g. T cell, alveolar macrophage')).toBeTruthy()
    expect(within(rowOf('ontology/PATO/')).getByText('e.g. female, male, normal')).toBeTruthy()
    expect(within(rowOf('genes/GENCODE/human')).getByText('e.g. TP53, CD8A')).toBeTruthy()
    expect(within(rowOf('genes/GENCODE/mouse')).getByText('e.g. Trp53, Cd8a')).toBeTruthy()
    expect(within(rowOf('builtin/NCBITaxon/')).getByText('e.g. Homo sapiens, Mus musculus')).toBeTruthy()
  })

  it('NCBITaxon shows built in', async () => {
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    expect(within(rowOf('builtin/NCBITaxon/')).getByText('2 terms, built in')).toBeTruthy()
    expect(within(rowOf('builtin/NCBITaxon/')).getByText('Organism')).toBeTruthy()
  })

  it('row opens the drawer with provenance and licence', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('ontology/CL/'))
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
    fireEvent.click(rowOf('ontology/PATO/'))
    let dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('www.example.org/licence/pato')).toBeTruthy()
    expect(within(dlg).getByText(/PATO:0000383/)).toBeTruthy()
    expect(within(dlg).getByText(/PATO:0000461/)).toBeTruthy()
    cleanup()
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    fireEvent.click(rowOf('builtin/NCBITaxon/'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('Not stated')).toBeTruthy()
  })

  it('offers a term lookup on ontology rows only', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('ontology/CL/'))
    let dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByRole('textbox')).toBeTruthy()
    cleanup()
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('genes/GENCODE/human'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).queryByRole('textbox')).toBeNull()
    cleanup()
    renderAt()
    await screen.findByText('NCBI Taxonomy')
    fireEvent.click(rowOf('builtin/NCBITaxon/'))
    dlg = await screen.findByRole('dialog')
    expect(within(dlg).queryByRole('textbox')).toBeNull()
  })

  it('drawer lists older releases still in use', async () => {
    renderAt()
    await screen.findByText('Cell Ontology')
    fireEvent.click(rowOf('ontology/CL/'))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText(/2024-05-01/)).toBeTruthy()
    expect(within(dlg).getByText(/used by 3 confirmed, 1 suggested mappings/)).toBeTruthy()
  })

  it('keeps the two GENCODE rows apart', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderAt()
    await screen.findByText('GENCODE mouse genes')
    expect(screen.getByText('GENCODE human genes')).toBeTruthy()
    expect(err.mock.calls.some((c) => /same key/i.test(String(c[0])))).toBe(false)
    err.mockRestore()
  })

  it('does not crash on a download URL without a scheme', async () => {
    renderAt()
    await screen.findByText('Human Developmental Stages')
    const link = within(rowOf('ontology/HsapDv/')).getByRole('link', { name: 'OBO Foundry' })
    expect(link.getAttribute('href')).toBe('https://www.example.org')
  })

  it('shows an error when loading fails', async () => {
    getReference.mockRejectedValue(new Error('boom'))
    renderAt()
    expect(await screen.findByText('boom')).toBeTruthy()
  })
})
