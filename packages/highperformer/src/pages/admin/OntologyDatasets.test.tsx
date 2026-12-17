import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import OntologyDatasets from './OntologyDatasets'
import type { CoverageRow } from './ontologyApi'
import { AdminDataContext, type AdminData } from './useAdminData'

const getCoverage = vi.hoisted(() => vi.fn())
const termSearch = vi.hoisted(() => vi.fn())
const searchAnyTerms = vi.hoisted(() => vi.fn())
vi.mock('./ontologyApi', () => ({ getCoverage, termSearch, searchAnyTerms }))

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

// Term search lists them in its own order: all, mac, crc.
const hit = (slug: string, name: string, collection: string, primary_status: string, derived_from: string[], level: string, per_term: object) => ({
  slug, name, collection, is_public: true, primary_status, derived_from, level, per_term,
})
const response = {
  terms: [{ term_id: MAC, label: 'macrophage' }, { term_id: NB, label: 'neuroblastoma' }],
  datasets: [
    hit('all', 'All Cells', 'HTAN', 'primary', [], 'harmonised', {
      [MAC]: { cells: 14344, values: ['Macrophage'], suggested: false },
      [NB]: { cells: 372619, values: ['Neuroblastoma'], suggested: false },
    }),
    hit('mac', 'Macrophages', 'HTAN', 'derived', ['all'], 'described', {
      [MAC]: { cells: 212, values: ['Macrophage', 'Mac_C1QC', 'Mac_SPP1', 'Mac_X'], suggested: true },
      [NB]: { cells: null, values: [], suggested: false },
    }),
    hit('crc', 'CRC atlas', 'Colorectal', 'primary', [], 'described', {
      [MAC]: { cells: 5, values: ['mac'], suggested: false },
      [NB]: { cells: 6, values: ['nb'], suggested: false },
    }),
  ],
}

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderIt(url = '/admin/ontology-mapping', datasets: { slug: string; name: string }[] = []) {
  return render(
    <AdminDataContext.Provider value={{ datasets } as unknown as AdminData}>
      <MemoryRouter initialEntries={[url]}>
        <OntologyDatasets />
        <Where />
      </MemoryRouter>
    </AdminDataContext.Provider>,
  )
}
const slugs = () => Array.from(document.querySelectorAll('tbody tr[data-row-key]')).map((r) => r.getAttribute('data-row-key'))
const tr = (slug: string) => document.querySelector(`tr[data-row-key="${slug}"]`) as HTMLElement
const box = () => screen.getByRole('combobox', { name: 'Terms' })
const both = `/admin/ontology-mapping?term=${MAC}&term=${NB}`

beforeEach(() => {
  getCoverage.mockReset()
  termSearch.mockReset()
  searchAnyTerms.mockReset()
  getCoverage.mockResolvedValue(rows)
  termSearch.mockResolvedValue(response)
  searchAnyTerms.mockResolvedValue([{ term_id: MAC, label: 'macrophage', ontology: 'CL', matched: null }])
})

describe('OntologyDatasets, no term chosen', () => {
  it('lists every coverage row, most work first, with its coverage cells', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    expect(slugs()).toEqual(['crc', 'mac', 'all', 'pbmc'])
    expect(termSearch).not.toHaveBeenCalled()
    const crc = tr('crc')
    expect(within(crc).getByText('0/58')).toBeTruthy()
    expect(within(crc).getByText('8 sugg. · 1 unmapped')).toBeTruthy()
    expect(within(crc).getByText('84')).toBeTruthy()
    expect(within(crc).getByText('today')).toBeTruthy()
    const mac = tr('mac')
    expect(within(mac).getByText('derived from All Cells')).toBeTruthy()
    expect(within(mac).getByText('HTAN')).toBeTruthy()
    expect(within(mac).getByText('3 days ago')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Cell type' })).toBeTruthy()
  })

  it('shows the one info line and no cross-link', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    expect(screen.getByText(
      'Terms match themselves or anything under them. Only confirmed mappings count unless Include suggestions is on. Cells are counted per dataset, not added up.',
    )).toBeTruthy()
    expect(screen.queryByText(/See which datasets still need mapping/)).toBeNull()
    expect(screen.queryByText(/Only confirmed mappings are searchable/)).toBeNull()
  })

  it('tags a derived dataset even with no parents, and names parents from the dataset list', async () => {
    getCoverage.mockResolvedValue([
      row('orphan', { primary_status: 'derived', derived_from: [] }),
      row('kid', { primary_status: 'derived', derived_from: ['parent'] }),
    ])
    renderIt('/admin/ontology-mapping', [{ slug: 'parent', name: 'Parent Atlas' }])
    await screen.findByText('ORPHAN')
    expect(within(tr('orphan')).getByText('derived')).toBeTruthy()
    expect(within(tr('kid')).getByText('derived from Parent Atlas')).toBeTruthy()
  })

  it('filters by level', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.mouseDown(screen.getByLabelText('Readiness'))
    fireEvent.click(await screen.findByTitle('Ontology mapped'))
    expect(slugs()).toEqual(['all'])
  })

  it('filters by collection', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.mouseDown(screen.getByLabelText('Collection'))
    fireEvent.click(await screen.findByTitle('HTAN'))
    expect(slugs()).toEqual(['mac', 'all'])
  })

  it('shows only datasets with suggestions to confirm', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.click(screen.getByRole('switch', { name: 'Has suggestions to confirm' }))
    expect(slugs()).toEqual(['crc', 'mac'])
  })

  it('hide derived filters rows', async () => {
    renderIt()
    await screen.findByText('Macrophages')
    fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
    expect(slugs()).toEqual(['crc', 'all', 'pbmc'])
  })

  it('says not recorded, and shows a dash for a field with no column', async () => {
    renderIt()
    await screen.findByText('PBMC')
    const r = tr('pbmc')
    expect(within(r).getByText('not recorded')).toBeTruthy()
    // Four fields with no column, plus the two dashes the row already had.
    expect(within(r).getAllByText('—')).toHaveLength(6)
  })

  it('explains the level on hover', async () => {
    renderIt()
    await screen.findByText('PBMC')
    fireEvent.mouseEnter(within(tr('pbmc')).getByText("Can't open"))
    expect(await screen.findByText('Bind a field')).toBeTruthy()
  })

  it('row opens the dataset Ontology mapping tab at the busiest field', async () => {
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.click(tr('crc'))
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe('/admin/datasets/crc?tab=ontology&field=cell_type'),
    )
  })

  it('leaves out the field when nothing is left to do', async () => {
    renderIt()
    await screen.findByText('All Cells')
    fireEvent.click(tr('all'))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/admin/datasets/all?tab=ontology'))
  })

  it('says when coverage fails to load', async () => {
    getCoverage.mockRejectedValue(new Error('boom'))
    renderIt()
    expect(await screen.findByText('boom')).toBeTruthy()
  })
})

describe('OntologyDatasets, terms chosen', () => {
  it('searches when a term is picked, narrowing the list to the result in its order', async () => {
    termSearch.mockResolvedValue({ ...response, terms: [response.terms[0]] })
    renderIt()
    await screen.findByText('CRC atlas')
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'macro' } })
    const opt = await screen.findByText('CL:0000235 — macrophage')
    expect(searchAnyTerms).toHaveBeenCalledWith('macro')
    fireEvent.click(opt)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], false))
    await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
    expect(screen.getByTestId('where').textContent).toContain(`term=${encodeURIComponent(MAC)}`)
  })

  it('adds a column per term, right after Level, with cells and matched values, and keeps coverage columns', async () => {
    renderIt(both)
    await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads.slice(0, 4)).toEqual(['Dataset', 'Readiness', 'macrophage', 'neuroblastoma'])
    expect(heads).toContain('Cell type')
    expect(heads.slice(-3)).toEqual(['To confirm', 'Flagged', 'Last change'])
    const all = tr('all')
    expect(within(all).getByText('14,344')).toBeTruthy()
    expect(within(all).getByText('372,619')).toBeTruthy()
    expect(within(all).getByText('Neuroblastoma')).toBeTruthy()
    expect(within(all).getByText('Ontology mapped')).toBeTruthy()
    expect(within(all).getAllByText('10/10').length).toBeGreaterThan(0)
    const link = within(all).getByText('All Cells').closest('a')
    expect(link?.getAttribute('href')).toBe('/admin/datasets/all?tab=ontology')
    const mac = tr('mac')
    expect(within(mac).getByText('derived from All Cells')).toBeTruthy()
    expect(within(mac).getByText('—')).toBeTruthy()
    expect(within(mac).getByText('+1 more')).toBeTruthy()
    expect(within(mac).getByText('incl. suggestions')).toBeTruthy()
    expect(within(mac).getByText('1/3')).toBeTruthy()
  })

  it('terms come from the URL', async () => {
    renderIt(both)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC, NB], false))
    await screen.findByText('All Cells')
    expect(document.querySelector('.ant-tag-close-icon')?.closest('.ant-tag')?.textContent).toContain('macrophage')
    expect(screen.getByRole('columnheader', { name: 'macrophage' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'neuroblastoma' })).toBeTruthy()
  })

  it('include suggestions refetches', async () => {
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], false))
    fireEvent.click(screen.getByRole('switch', { name: 'Include suggestions' }))
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], true))
  })

  it('says Searching while a term search is in flight', async () => {
    searchAnyTerms.mockReturnValue(new Promise(() => {}))
    renderIt()
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'macro' } })
    expect(await screen.findByText('Searching…')).toBeTruthy()
    expect(screen.queryByText('No matching terms')).toBeNull()
  })

  it('says nothing about no matches before the search result arrives', async () => {
    termSearch.mockReturnValue(new Promise(() => {}))
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    await waitFor(() => expect(termSearch).toHaveBeenCalled())
    expect(screen.queryByText(/No datasets/)).toBeNull()
  })

  it('empty state follows Include suggestions, for one term and for several', async () => {
    termSearch.mockResolvedValue({ terms: response.terms, datasets: [] })
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    expect(await screen.findByText('No datasets have a confirmed mapping to this term. Turn on Include suggestions to count suggested ones too.')).toBeTruthy()
    cleanup()
    renderIt(both)
    expect(await screen.findByText('No datasets have a confirmed mapping to these terms. Turn on Include suggestions to count suggested ones too.')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Include suggestions' }))
    expect(await screen.findByText('No datasets match')).toBeTruthy()
    expect(slugs()).toEqual([])
  })

  it('says all matching datasets are derived when Hide derived hides every row', async () => {
    termSearch.mockResolvedValue({ ...response, datasets: [response.datasets[1]] })
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    await screen.findByText('Macrophages')
    fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
    expect(await screen.findByText('All matching datasets are derived. Turn off Hide derived to see them.')).toBeTruthy()
  })

  it('waits for coverage before showing a count, rows or an empty state', async () => {
    getCoverage.mockReturnValue(new Promise(() => {}))
    renderIt(both)
    await waitFor(() => expect(termSearch).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText(/datasets? (have|has)/)).toBeNull()
    expect(screen.queryByText(/No datasets/)).toBeNull()
    expect(slugs()).toEqual([])
  })

  it('shows a term search error', async () => {
    termSearch.mockRejectedValue(new Error('search broke'))
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    expect(await screen.findByText('search broke')).toBeTruthy()
  })

  describe('filters still apply', () => {
    it('Readiness', async () => {
      renderIt(both)
      await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
      fireEvent.mouseDown(screen.getByLabelText('Readiness'))
      fireEvent.click(await screen.findByTitle('Core fields linked'))
      expect(slugs()).toEqual(['mac', 'crc'])
    })

    it('Collection', async () => {
      renderIt(both)
      await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
      fireEvent.mouseDown(screen.getByLabelText('Collection'))
      fireEvent.click(await screen.findByTitle('HTAN'))
      expect(slugs()).toEqual(['all', 'mac'])
    })

    it('Has suggestions to confirm', async () => {
      renderIt(both)
      await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
      fireEvent.click(screen.getByRole('switch', { name: 'Has suggestions to confirm' }))
      expect(slugs()).toEqual(['mac', 'crc'])
    })

    it('Hide derived', async () => {
      renderIt(both)
      await waitFor(() => expect(slugs()).toEqual(['all', 'mac', 'crc']))
      fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
      expect(slugs()).toEqual(['all', 'crc'])
    })
  })

  it('ignores a late response for an older selection', async () => {
    let late!: (v: unknown) => void
    termSearch.mockImplementation((ids: string[]) =>
      ids.length === 1 ? new Promise((r) => { late = r }) : Promise.resolve({ ...response, datasets: [response.datasets[0]] }),
    )
    searchAnyTerms.mockResolvedValue([{ term_id: NB, label: 'neuroblastoma', ontology: 'MONDO', matched: null }])
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    await waitFor(() => expect(termSearch).toHaveBeenCalledWith([MAC], false))
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'neuro' } })
    fireEvent.click(await screen.findByText('MONDO:0005072 — neuroblastoma'))
    await waitFor(() => expect(slugs()).toEqual(['all']))
    late({ ...response, terms: [response.terms[0]], datasets: [response.datasets[1]] })
    await new Promise((r) => setTimeout(r, 20))
    expect(slugs()).toEqual(['all'])
  })
})

describe('OntologyDatasets, result count', () => {
  it('counts datasets with no term, after filters', async () => {
    renderIt()
    expect(await screen.findByText('4 datasets')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
    expect(screen.getByText('3 datasets')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Has suggestions to confirm' }))
    expect(screen.getByText('1 dataset')).toBeTruthy()
  })

  it('counts datasets that have the terms, after filters', async () => {
    renderIt(both)
    expect(await screen.findByText('3 datasets have both terms')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Hide derived' }))
    expect(screen.getByText('2 datasets have both terms')).toBeTruthy()
    fireEvent.mouseDown(screen.getByLabelText('Collection'))
    fireEvent.click(await screen.findByTitle('HTAN'))
    expect(screen.getByText('1 dataset has both terms')).toBeTruthy()
  })

  it('words the count for one term and for three or more', async () => {
    termSearch.mockResolvedValue({ ...response, terms: [response.terms[0]] })
    renderIt(`/admin/ontology-mapping?term=${MAC}`)
    expect(await screen.findByText('3 datasets have this term')).toBeTruthy()
    cleanup()
    termSearch.mockResolvedValue({ ...response, terms: [...response.terms, { term_id: 'X:1', label: 'x' }] })
    renderIt(`/admin/ontology-mapping?term=${MAC}&term=${NB}&term=X:1`)
    expect(await screen.findByText('3 datasets have all 3 terms')).toBeTruthy()
  })
})

