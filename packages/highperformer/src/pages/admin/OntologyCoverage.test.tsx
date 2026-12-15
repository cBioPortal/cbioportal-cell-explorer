import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import OntologyCoverage from './OntologyCoverage'
import type { CoverageRow } from './ontologyApi'
import { AdminDataContext, type AdminData } from './useAdminData'

const getCoverage = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ getCoverage }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const fc = (field: string, label: string, x: Partial<CoverageRow['fields'][number]> = {}) => ({
  field, label, bound: true, total: 10, mapped: 10, suggested: 0, unmapped: 0, flagged: 0, orphaned: 0, ...x,
})
const core = (x: Record<string, Partial<CoverageRow['fields'][number]>> = {}) => [
  fc('cell_type', 'Cell type', x.cell_type),
  fc('tissue', 'Tissue', x.tissue),
  fc('disease', 'Disease', x.disease),
  fc('assay', 'Assay', x.assay),
  fc('organism', 'Organism', x.organism),
]
const row = (slug: string, x: Partial<CoverageRow> = {}): CoverageRow => ({
  slug, name: slug.toUpperCase(), collection: null, primary_status: 'primary', derived_from: [],
  level: 'harmonised', fields: core(), unconfirmed: 0, last_change: null, missing: [], ...x,
})

const rows: CoverageRow[] = [
  row('crc', {
    name: 'CRC atlas', collection: 'Colorectal', level: 'described', unconfirmed: 84,
    last_change: new Date().toISOString(),
    fields: core({
      cell_type: { mapped: 0, total: 58, suggested: 58 },
      disease: { mapped: 0, total: 9, suggested: 8, unmapped: 1 },
      tissue: { mapped: 0, total: 12, suggested: 12 },
    }),
  }),
  row('mac', {
    name: 'Macrophages', collection: 'HTAN', primary_status: 'derived', derived_from: ['all'], level: 'described',
    unconfirmed: 2, last_change: new Date(Date.now() - 3 * 86400_000).toISOString(),
    fields: core({ cell_type: { mapped: 1, total: 3, suggested: 2 } }),
  }),
  row('all', { name: 'All Cells', collection: 'HTAN' }),
  row('pbmc', {
    name: 'PBMC', level: 'not_explorable', primary_status: 'primary',
    missing: [{ text: 'Bind a field', tab: 'fields', field: null }],
    fields: [
      fc('cell_type', 'Cell type', { total: null, mapped: 0 }),
      ...['tissue', 'disease', 'assay', 'organism'].map((f) => fc(f, f, { bound: false, total: null, mapped: 0 })),
    ],
  } as Partial<CoverageRow>),
]

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
const renderIt = (datasets: { slug: string; name: string }[] = []) =>
  render(
    <AdminDataContext.Provider value={{ datasets } as unknown as AdminData}>
      <MemoryRouter initialEntries={['/admin/ontology?tab=coverage']}>
        <OntologyCoverage />
        <Where />
      </MemoryRouter>
    </AdminDataContext.Provider>,
  )
const names = () => Array.from(document.querySelectorAll('tbody tr[data-row-key]')).map((r) => r.getAttribute('data-row-key'))

beforeEach(() => {
  getCoverage.mockReset()
  getCoverage.mockResolvedValue(rows)
})

describe('OntologyCoverage', () => {
  it('tags a derived dataset even with no parents, and names parents from the dataset list', async () => {
    getCoverage.mockResolvedValue([
      row('orphan', { primary_status: 'derived', derived_from: [] }),
      row('kid', { primary_status: 'derived', derived_from: ['parent'] }),
    ])
    renderIt([{ slug: 'parent', name: 'Parent Atlas' }])
    await screen.findByText('ORPHAN')
    expect(within(document.querySelector('tr[data-row-key="orphan"]') as HTMLElement).getByText('derived')).toBeTruthy()
    const kid = document.querySelector('tr[data-row-key="kid"]') as HTMLElement
    fireEvent.mouseEnter(within(kid).getByText('derived'))
    expect(await screen.findByText('Derived from Parent Atlas')).toBeTruthy()
  })

  it('lists datasets most work first', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    expect(names()).toEqual(['crc', 'mac', 'all', 'pbmc'])
    expect(screen.getByText(/Only confirmed mappings are searchable/)).toBeTruthy()
    const crc = document.querySelector('tr[data-row-key="crc"]') as HTMLElement
    expect(within(crc).getByText('0/58')).toBeTruthy()
    expect(within(crc).getByText('8 sugg. · 1 unmapped')).toBeTruthy()
    expect(within(crc).getByText('84')).toBeTruthy()
    expect(within(crc).getByText('today')).toBeTruthy()
    const mac = document.querySelector('tr[data-row-key="mac"]') as HTMLElement
    expect(within(mac).getByText('derived')).toBeTruthy()
    expect(within(mac).getByText('HTAN')).toBeTruthy()
    expect(within(mac).getByText('3 days ago')).toBeTruthy()
  })

  it('filters by level', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.mouseDown(screen.getByLabelText('Level'))
    fireEvent.click(await screen.findByTitle('Harmonised'))
    expect(names()).toEqual(['all'])
  })

  it('filters by collection', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.mouseDown(screen.getByLabelText('Collection'))
    fireEvent.click(await screen.findByTitle('HTAN'))
    expect(names()).toEqual(['mac', 'all'])
  })

  it('shows only datasets with suggestions to confirm', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.click(screen.getByRole('switch', { name: 'Has suggestions to confirm' }))
    expect(names()).toEqual(['crc', 'mac'])
  })

  it('says not recorded and not bound', async () => {
    renderIt()
    await screen.findByText('PBMC')
    const r = document.querySelector('tr[data-row-key="pbmc"]') as HTMLElement
    expect(within(r).getByText('not recorded')).toBeTruthy()
    expect(within(r).getAllByText('not bound')).toHaveLength(4)
    expect(within(r).getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })

  it('explains the level on hover', async () => {
    renderIt()
    await screen.findByText('PBMC')
    const r = document.querySelector('tr[data-row-key="pbmc"]') as HTMLElement
    fireEvent.mouseEnter(within(r).getByText('Not explorable'))
    expect(await screen.findByText('Bind a field')).toBeTruthy()
  })

  it('row opens the dataset Ontology tab at the busiest field', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.click(document.querySelector('tr[data-row-key="crc"]') as HTMLElement)
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe('/admin/datasets/crc?tab=ontology&field=cell_type'),
    )
  })

  it('leaves out the field when nothing is left to do', async () => {
    renderIt()
    await screen.findByText('All Cells')
    fireEvent.click(document.querySelector('tr[data-row-key="all"]') as HTMLElement)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin/datasets/all?tab=ontology'))
  })

  it('says when coverage fails to load', async () => {
    getCoverage.mockRejectedValue(new Error('boom'))
    renderIt()
    expect(await screen.findByText('boom')).toBeTruthy()
  })
})
