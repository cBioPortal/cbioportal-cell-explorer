import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import BindingPicker from './BindingPicker'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset, AdminField, FieldBinding } from './types'

// The result comes from a plain function: a vi.fn() wrapping a rejected promise leaves a derived rejection unhandled.
const save = vi.hoisted(() => ({
  impl: (() => Promise.resolve(undefined)) as () => Promise<unknown>,
}))
const setBinding = vi.hoisted(() => vi.fn())
const searchTerms = vi.hoisted(() => vi.fn())
vi.mock('./valueMapApi', () => ({ searchTerms }))
vi.mock('./bindingsApi', () => ({
  setBinding: (...args: unknown[]) => {
    setBinding(...args)
    return save.impl()
  },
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
beforeEach(() => {
  setBinding.mockReset()
  searchTerms.mockReset()
  save.impl = () => Promise.resolve(undefined)
})

const field = (key: string, label: string, suggested: string[], filter: AdminField['filter'] = null, terms = true): AdminField =>
  ({
    key, label, kind: terms ? 'schema' : 'custom', canonical: key, suggested, description: null, filter,
    ontologies: [], release: null, has_terms: terms, placeholders: [],
  }) as AdminField

const fields = [
  field('tissue', 'Tissue', ['organ'], { order: 1, enabled: true }),
  field('cell_type', 'Cell type', ['author_cell_type'], { order: 2, enabled: true }),
  field('disease', 'Disease', [], { order: 3, enabled: false }),
  field('organism', 'Organism', []),
  field('grade', 'Grade', [], null, false),
  field('is_primary', 'Is primary data', []),
]
const [tissue, cellType, disease, organism, grade, isPrimary] = fields

const col = (name: string, extra: object = {}) => ({
  name, dtype: 'categorical', cardinality: 5, values: ['a', 'b', 'c', 'd', 'e'], ...extra,
})
const baseCols = [
  col('tissue'),
  col('cell_type'),
  col('author_cell_type'),
  col('free_text', { dtype: 'string', values: null, cardinality: 9000 }),
]

type B = Partial<FieldBinding> & { field: string }
const bind = (x: B): FieldBinding => ({ state: 'auto', column: null, constant: null, values: null, problem: null, ...x })
// Tissue and Cell type auto on their canonical columns; Disease and Organism auto with nothing.
const autoBindings: B[] = [
  { field: 'tissue', column: 'tissue' },
  { field: 'cell_type', column: 'cell_type' },
  { field: 'disease' },
  { field: 'organism' },
  { field: 'grade' },
  { field: 'is_primary' },
]

function ds(bindings: B[] = autoBindings, columns: object[] | null = baseCols, slug = 'alpha'): AdminDataset {
  const metadata = columns == null ? null : { obs_columns: columns, status: 'ok' }
  return { id: slug, slug, bindings: bindings.map(bind), metadata } as unknown as AdminDataset
}

function renderPicker(dataset: AdminDataset, f: AdminField = cellType, draft?: { store: string; version: number }) {
  const onSaved = vi.fn(async () => {})
  const value = {
    status: 'ready', datasets: [dataset], collections: [], datasources: [], fields, filters: [],
    reload: async () => {}, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
  } as unknown as AdminData
  const binding = dataset.bindings.find((b) => b.field === f.key)!
  render(
    <AdminDataContext.Provider value={value}>
      <BindingPicker dataset={dataset} field={f} binding={binding} onSaved={onSaved} store={draft?.store} version={draft?.version} />
    </AdminDataContext.Provider>,
  )
  return { onSaved }
}
const combo = (label: string) => screen.getByRole('combobox', { name: `${label} source` })
const open = (label: string) => fireEvent.mouseDown(combo(label))
const closed = (label: string) => combo(label).closest('.ant-select')!.textContent

describe('BindingPicker', () => {
  it('shows Auto and the resolved column', () => {
    renderPicker(ds())
    expect(closed('Cell type')).toContain('Auto')
    expect(closed('Cell type')).toContain('cell_type')
  })

  it('saves a chosen column and calls onSaved with the binding', async () => {
    const saved = bind({ field: 'cell_type', state: 'column', column: 'author_cell_type' })
    save.impl = () => Promise.resolve(saved)
    const { onSaved } = renderPicker(ds())
    open('Cell type')
    fireEvent.click(await screen.findByText('author_cell_type'))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved))
    expect(setBinding).toHaveBeenCalledWith('alpha', 'cell_type', { state: 'column', column: 'author_cell_type' }, undefined)
  })

  it('on a version that is not live, says the link saved to that version', async () => {
    save.impl = () => Promise.resolve(bind({ field: 'cell_type', state: 'column', column: 'author_cell_type' }))
    renderPicker(ds(), cellType, { store: 'draft', version: 2 })
    open('Cell type')
    fireEvent.click(await screen.findByText('author_cell_type'))
    expect(await screen.findByText('Saved to version 2')).toBeTruthy()
  })

  it('says so when the save worked but the reload after it failed', async () => {
    save.impl = () => Promise.resolve(bind({ field: 'disease', state: 'none' }))
    const dataset = ds()
    const value = {
      status: 'ready', datasets: [dataset], collections: [], datasources: [], fields, filters: [],
      reload: async () => {}, replaceDataset: () => {}, saving: new Set<string>(), setSaving: () => {},
    } as unknown as AdminData
    render(
      <AdminDataContext.Provider value={value}>
        <BindingPicker dataset={dataset} field={disease} binding={dataset.bindings[2]} onSaved={() => Promise.reject(new Error('Request failed (500)'))} />
      </AdminDataContext.Provider>,
    )
    open('Disease')
    fireEvent.click(await screen.findByText(/block: this dataset gets no Disease/))
    expect(await screen.findByText('Saved, but reloading failed: Request failed (500)')).toBeTruthy()
  })

  it('saves a constant typed after choosing Constant, on Enter', async () => {
    const { onSaved } = renderPicker(ds(), grade)
    open('Grade')
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Grade constant' })
    fireEvent.change(input, { target: { value: 'high' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'grade', { state: 'constant', constant: 'high' }, undefined))
    fireEvent.blur(input)
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(setBinding).toHaveBeenCalledTimes(1)
  })

  it('saves a changed constant on blur and ignores an unchanged one', async () => {
    renderPicker(ds([{ field: 'grade', state: 'constant', constant: 'high', values: ['high'] }]), grade)
    expect(closed('Grade')).toContain('Constant')
    const input = screen.getByRole('textbox', { name: 'Grade constant' }) as HTMLInputElement
    expect(input.value).toBe('high')
    fireEvent.blur(input)
    expect(setBinding).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '  low ' } })
    fireEvent.blur(input)
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'grade', { state: 'constant', constant: 'low' }, undefined))
  })

  it('a blank constant saves nothing', async () => {
    renderPicker(ds(), grade)
    open('Grade')
    fireEvent.click(await screen.findByText('Constant…'))
    const input = await screen.findByRole('textbox', { name: 'Grade constant' })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    fireEvent.blur(input)
    expect(setBinding).not.toHaveBeenCalled()
  })

  it('on a field with terms, Constant… searches terms and saves the picked one', async () => {
    searchTerms.mockResolvedValue([{ term_id: 'NCBITaxon:9606', label: 'Homo sapiens', ontology: 'NCBITaxon', matched: 'human' }])
    const { onSaved } = renderPicker(ds(), organism)
    open('Organism')
    fireEvent.click(await screen.findByText('Constant…'))
    expect(screen.queryByRole('textbox', { name: 'Organism constant' })).toBeNull()
    const box = screen.getByRole('combobox', { name: 'Organism constant maps to' })
    fireEvent.mouseDown(box)
    fireEvent.change(box, { target: { value: 'human' } })
    await waitFor(() => expect(searchTerms).toHaveBeenCalledWith('organism', 'human'))
    fireEvent.click(await screen.findByText(/NCBITaxon:9606 — Homo sapiens/))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'organism', { state: 'constant', term: 'NCBITaxon:9606' }, undefined))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('shows a constant\'s term id beside its label', () => {
    renderPicker(ds([{ field: 'organism', state: 'constant', constant: 'Homo sapiens', constant_term: 'NCBITaxon:9606', values: ['Homo sapiens'] }]), organism)
    expect(closed('Organism')).toContain('Constant')
    expect(screen.getByText('NCBITaxon:9606', { selector: 'code' })).toBeTruthy()
    expect(screen.getByText(/Homo sapiens/)).toBeTruthy()
  })

  it('asks for a term in place of an old typed constant', () => {
    renderPicker(ds([{ field: 'organism', state: 'constant', constant: 'human', values: ['human'] }]), organism)
    expect(screen.getByText(/every cell: human/)).toBeTruthy()
    expect(screen.getByText(/pick a term to replace it/)).toBeTruthy()
  })

  it('leaving the term search without a pick saves nothing and drops the new constant', async () => {
    renderPicker(ds(), organism)
    open('Organism')
    fireEvent.click(await screen.findByText('Constant…'))
    const box = screen.getByRole('combobox', { name: 'Organism constant maps to' })
    expect(box.closest('.ant-select')!.textContent).toContain('Search organisms…')
    fireEvent.blur(box)
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Organism constant maps to' })).toBeNull())
    expect(setBinding).not.toHaveBeenCalled()
    expect(closed('Organism')).not.toContain('Constant')
  })

  it('on Is primary data, leaving true/false without a pick drops the new constant', async () => {
    renderPicker(ds(), isPrimary)
    open('Is primary data')
    fireEvent.click(await screen.findByText('Constant…'))
    const group = await screen.findByRole('radiogroup', { name: 'Is primary data constant maps to' }).catch(() => null)
      ?? screen.getByLabelText('Is primary data constant maps to')
    await waitFor(() => expect(group.contains(document.activeElement)).toBe(true))
    fireEvent.blur(document.activeElement!)
    await waitFor(() => expect(screen.queryByText('true')).toBeNull())
    expect(setBinding).not.toHaveBeenCalled()
    expect(closed('Is primary data')).not.toContain('Constant')
  })

  it('on Is primary data, Constant… offers true and false', async () => {
    renderPicker(ds(), isPrimary)
    open('Is primary data')
    fireEvent.click(await screen.findByText('Constant…'))
    fireEvent.click(await screen.findByText('true'))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'is_primary', { state: 'constant', term: 'true' }, undefined))
  })

  it('None saves state none', async () => {
    renderPicker(ds(), disease)
    open('Disease')
    fireEvent.click(await screen.findByText(/block: this dataset gets no Disease/))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'disease', { state: 'none' }, undefined))
  })

  it('Auto saves state auto', async () => {
    renderPicker(ds([...autoBindings.slice(0, 2), { field: 'disease', state: 'none' }]), disease)
    open('Disease')
    fireEvent.click(await screen.findByText('Auto', { selector: '.ant-select-item-option *' }))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'disease', { state: 'auto' }, undefined))
  })

  it('back to auto saves state auto', async () => {
    renderPicker(ds([{ field: 'disease', state: 'none' }]), disease)
    fireEvent.click(screen.getByRole('button', { name: /back to auto/ }))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'disease', { state: 'auto' }, undefined))
  })

  it('shows the 422 detail and keeps the previous value', async () => {
    save.impl = () => Promise.reject(new Error('author_cell_type already feeds Tissue'))
    const { onSaved } = renderPicker(ds())
    open('Cell type')
    fireEvent.click(await screen.findByText('author_cell_type'))
    expect(await screen.findByText('author_cell_type already feeds Tissue')).toBeTruthy()
    expect(onSaved).not.toHaveBeenCalled()
    expect(closed('Cell type')).toContain('Auto')
    expect(closed('Cell type')).not.toContain('author_cell_type')
  })

  it('Use saves the suggestion for a missing filter', async () => {
    renderPicker(ds([{ field: 'tissue', column: 'tissue' }, { field: 'cell_type' }], [col('tissue'), col('author_cell_type')]))
    expect(screen.getByText(/Suggested:/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use' }))
    await waitFor(() => expect(setBinding).toHaveBeenCalledWith('alpha', 'cell_type', { state: 'column', column: 'author_cell_type' }, undefined))
  })

  it('disables a column another field holds, a turned-off filter included', async () => {
    renderPicker(ds([...autoBindings.slice(0, 2), { field: 'disease', state: 'column', column: 'author_cell_type' }, { field: 'organism' }]))
    open('Cell type')
    const tissueNote = await screen.findByText(/used by Tissue/)
    expect(tissueNote.closest('.ant-select-item-option')?.classList.contains('ant-select-item-option-disabled')).toBe(true)
    const off = screen.getByText('used by Disease (off)')
    expect(off.closest('.ant-select-item-option')?.classList.contains('ant-select-item-option-disabled')).toBe(true)
    expect(screen.queryByText('free_text')).toBeNull()
  })

  it('offers Auto, Constant and None but no columns before a usable harvest', async () => {
    renderPicker(ds(autoBindings, [{ name: 'tissue', dtype: 'string' }]))
    expect(screen.getByText("Refresh this dataset's metadata to choose columns")).toBeTruthy()
    open('Cell type')
    expect(await screen.findByText('Constant…')).toBeTruthy()
    expect(screen.queryByText('Other columns')).toBeNull()
  })

  it('reads Broken and the problem column for a column that cannot be used', () => {
    renderPicker(ds([{ field: 'cell_type', state: 'column', column: 'gone', problem: 'missing' }]))
    expect(closed('Cell type')).toContain('Broken')
    expect(closed('Cell type')).toContain('gone')
  })

  it('reads Choose a column for a filter nothing feeds, and for a column binding with no column', () => {
    renderPicker(ds([{ field: 'cell_type' }], [col('leiden')]))
    expect(closed('Cell type')).toContain('Choose a column')
    cleanup()
    renderPicker(ds([{ field: 'cell_type', state: 'column' }], [col('leiden')]))
    expect(closed('Cell type')).toContain('Choose a column')
  })

  it('reads Auto, no column for a non-filter field nothing feeds', () => {
    renderPicker(ds(), organism)
    expect(closed('Organism')).toContain('Auto')
    expect(closed('Organism')).toContain('no column')
  })

  it('Auto names the canonical column even when another column is set', async () => {
    renderPicker(ds([{ field: 'cell_type', state: 'column', column: 'author_cell_type' }], [col('cell_type'), col('author_cell_type')]))
    open('Cell type')
    expect(await screen.findByText('currently cell_type')).toBeTruthy()
  })

  it('Auto never names a suggestion and skips a column another field holds', async () => {
    renderPicker(ds([{ field: 'tissue', state: 'column', column: 'cell_type' }, { field: 'cell_type', state: 'none' }], [col('cell_type'), col('author_cell_type')]))
    open('Cell type')
    expect(await screen.findByText('no column', { selector: '.ant-select-item-option *' })).toBeTruthy()
    expect(screen.queryByText('currently cell_type')).toBeNull()
    expect(screen.queryByText('currently author_cell_type')).toBeNull()
  })

  it('filters options by column name as you type', async () => {
    renderPicker(ds(autoBindings, [...baseCols, col('leiden')]))
    open('Cell type')
    expect(await screen.findByText('leiden')).toBeTruthy()
    fireEvent.change(combo('Cell type'), { target: { value: 'auth' } })
    await waitFor(() => expect(screen.queryByText('leiden')).toBeNull())
    expect(screen.getByText('author_cell_type', { selector: '.ant-select-item-option *' })).toBeTruthy()
  })

  it('gives the dropdown a fixed width and ellipsizes option lines', async () => {
    renderPicker(ds())
    open('Cell type')
    const sub = (await screen.findAllByText(/5 values/))[0]
    expect(sub.style.textOverflow).toBe('ellipsis')
    const popup = document.querySelector('.ant-select-dropdown') as HTMLElement
    expect(popup.style.width || popup.style.minWidth).toMatch(/360/)
  })

  describe('per-dataset save lock', () => {
    function Harness() {
      const [saving, setSavingSet] = useState<ReadonlySet<string>>(new Set())
      const setSaving = (slug: string, on: boolean) =>
        setSavingSet((prev) => {
          const next = new Set(prev)
          if (on) next.add(slug)
          else next.delete(slug)
          return next
        })
      const a = ds([{ field: 'tissue', column: 'tissue' }, { field: 'cell_type' }], [col('tissue'), col('author_cell_type')])
      const b = ds(autoBindings, baseCols, 'beta')
      const value = {
        status: 'ready', datasets: [a, b], collections: [], datasources: [], fields, filters: [],
        replaceDataset: () => {}, reload: async () => {}, saving, setSaving,
      } as unknown as AdminData
      const pick = (d: AdminDataset, f: AdminField) => (
        <BindingPicker dataset={d} field={f} binding={d.bindings.find((x) => x.field === f.key)!} onSaved={async () => {}} />
      )
      return (
        <AdminDataContext.Provider value={value}>
          <div data-testid="a-cell">{pick(a, cellType)}</div>
          <div data-testid="a-tissue">{pick(a, tissue)}</div>
          <div data-testid="b-cell">{pick(b, cellType)}</div>
        </AdminDataContext.Provider>
      )
    }

    it('disables sibling pickers of the same dataset while a save is in flight', async () => {
      let resolve!: (v: unknown) => void
      save.impl = () => new Promise((r) => { resolve = r })
      render(<Harness />)
      const box = (testid: string, label: string) =>
        within(screen.getByTestId(testid)).getByRole('combobox', { name: `${label} source` })
      fireEvent.click(within(screen.getByTestId('a-cell')).getByRole('button', { name: 'Use' }))
      await waitFor(() => expect(box('a-tissue', 'Tissue').hasAttribute('disabled')).toBe(true))
      expect(box('a-cell', 'Cell type').hasAttribute('disabled')).toBe(true)
      expect(box('b-cell', 'Cell type').hasAttribute('disabled')).toBe(false)
      resolve(bind({ field: 'cell_type', state: 'column', column: 'author_cell_type' }))
      await waitFor(() => expect(box('a-tissue', 'Tissue').hasAttribute('disabled')).toBe(false))
    })
  })
})
