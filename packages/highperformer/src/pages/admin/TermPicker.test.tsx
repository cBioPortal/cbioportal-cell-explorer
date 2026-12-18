import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import TermPicker from './TermPicker'
import type { MapEntry } from './types'

const searchTerms = vi.hoisted(() => vi.fn())
vi.mock('./valueMapApi', () => ({ searchTerms }))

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
  searchTerms.mockReset()
})

const entry = (target: string, label: string | null): MapEntry => ({
  target, label, status: 'suggested', source: 'term_match', release: null, flag: null, replaced_by: null,
  updated_by: 'system', updated_at: '2026-12-15T10:00:00Z',
})

const hits = [
  { term_id: 'PATO:0000461', label: 'normal', ontology: 'PATO', matched: 'healthy' },
  { term_id: 'MONDO:0005575', label: 'colorectal cancer', ontology: 'MONDO', matched: null },
]

const box = () => screen.getByRole('combobox', { name: 'healthy maps to' })
const options = () => Array.from(document.querySelectorAll<HTMLElement>('.ant-select-dropdown .ant-select-item-option'))

function renderPicker(onPick = vi.fn(), props: Partial<Parameters<typeof TermPicker>[0]> = {}) {
  render(
    <TermPicker
      field="disease"
      name="healthy"
      ontologies={['MONDO', 'PATO']}
      placeholders={['unknown']}
      entry={null}
      onPick={onPick}
      {...props}
    />,
  )
  return onPick
}

describe('TermPicker', () => {
  it('shows the current target: the term id and its label', () => {
    renderPicker(vi.fn(), { entry: entry('MONDO:0005575', 'colorectal cancer') })
    expect(screen.getByText('MONDO:0005575', { selector: 'code' })).toBeTruthy()
    expect(screen.getByText('colorectal cancer')).toBeTruthy()
  })

  it('shows a placeholder target in italics', () => {
    renderPicker(vi.fn(), { entry: entry('unknown', null) })
    expect(screen.getByText('unknown').closest('i')).toBeTruthy()
  })

  it('offers the placeholders before anything is typed, and does not search under 2 characters', async () => {
    renderPicker()
    fireEvent.mouseDown(box())
    await waitFor(() => expect(options().map((o) => o.textContent)).toEqual(['unknown']))
    fireEvent.change(box(), { target: { value: 'h' } })
    await new Promise((r) => setTimeout(r, 300))
    expect(searchTerms).not.toHaveBeenCalled()
  })

  it('offers every placeholder, with a hint, when no term matches', async () => {
    searchTerms.mockResolvedValue([])
    renderPicker(vi.fn(), { placeholders: ['unknown', 'na'] })
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'doublet' } })
    await waitFor(() => expect(options().map((o) => o.textContent)).toEqual(['unknown', 'na']))
    expect(screen.getByText("No matching terms. Use a placeholder instead: its cells won't match any term search.")).toBeTruthy()
  })

  it('searches once typing pauses, listing placeholders first then hits with the matched synonym', async () => {
    searchTerms.mockResolvedValue(hits)
    renderPicker(vi.fn(), { placeholders: ['unknown', 'na'] })
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'he' } })
    fireEvent.change(box(), { target: { value: 'hea' } })
    fireEvent.change(box(), { target: { value: 'n' } })
    fireEvent.change(box(), { target: { value: 'na' } })
    await waitFor(() => expect(searchTerms).toHaveBeenCalledTimes(1))
    expect(searchTerms).toHaveBeenCalledWith('disease', 'na')
    await waitFor(() => expect(options()).toHaveLength(3))
    const texts = options().map((o) => o.textContent)
    expect(texts[0]).toBe('na')
    expect(texts[1]).toContain('PATO:0000461 — normal')
    expect(texts[1]).toContain('healthy')
    expect(texts[2]).toBe('MONDO:0005575 — colorectal cancer')
  })

  it('says when the search fails', async () => {
    searchTerms.mockImplementation(async () => { throw new Error('Request failed (500)') })
    renderPicker()
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'heal' } })
    expect(await screen.findByText('Request failed (500)')).toBeTruthy()
  })

  it('picks a hit', async () => {
    searchTerms.mockResolvedValue(hits)
    const onPick = renderPicker()
    fireEvent.mouseDown(box())
    fireEvent.change(box(), { target: { value: 'heal' } })
    await waitFor(() => expect(options().length).toBeGreaterThan(0))
    fireEvent.click(options().find((o) => o.textContent?.startsWith('PATO:0000461'))!)
    expect(onPick).toHaveBeenCalledWith('PATO:0000461')
  })

  it('picks a placeholder', async () => {
    const onPick = renderPicker()
    fireEvent.mouseDown(box())
    await waitFor(() => expect(options()).toHaveLength(1))
    fireEvent.click(options()[0])
    expect(onPick).toHaveBeenCalledWith('unknown')
  })

  it('re-picking the current target picks it again, so a suggestion can be confirmed', async () => {
    const onPick = renderPicker(vi.fn(), { entry: entry('unknown', null) })
    fireEvent.mouseDown(box())
    await waitFor(() => expect(options()).toHaveLength(1))
    fireEvent.click(options()[0])
    expect(onPick).toHaveBeenCalledWith('unknown')
  })

  it('uses a true/false control for is_primary', () => {
    const onPick = renderPicker(vi.fn(), { field: 'is_primary', name: '1', ontologies: [], placeholders: [] })
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(screen.getByText('false'))
    expect(onPick).toHaveBeenCalledWith('false')
    expect(searchTerms).not.toHaveBeenCalled()
  })
})
