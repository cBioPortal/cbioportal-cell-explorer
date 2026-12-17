import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import MapHistoryCard from './MapHistoryCard'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminField, MapBatch } from './types'

const api = vi.hoisted(() => ({ listMapHistory: vi.fn(), undoBatch: vi.fn(), restoreMap: vi.fn() }))
vi.mock('./valueMapApi', () => api)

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
  for (const f of Object.values(api)) f.mockReset()
})

const field = (key: string, label: string) =>
  ({ key, label, kind: 'schema', canonical: key, suggested: [], ontologies: [], release: null, has_terms: false, placeholders: [], description: null, filter: null }) as AdminField
const fields = [field('disease', 'Disease'), field('tissue', 'Tissue')]
const FIELD_CHOICES = [{ key: 'disease', label: 'Disease' }, { key: 'tissue', label: 'Tissue' }]

const batch = (id: string, extra: Partial<MapBatch> = {}): MapBatch => ({
  batch_id: id, action: 'suggest', actor: 'system', at: '2026-12-10T09:00:00', field_keys: ['disease'], count: 7, rows: [], ...extra,
})

function renderCard(onChanged = vi.fn(async () => {}), refresh = 0, field?: string) {
  const value = { fields } as unknown as AdminData
  const ui = (r: number) => (
    <AdminDataContext.Provider value={value}>
      <MapHistoryCard slug="alpha" fields={FIELD_CHOICES} refresh={r} onChanged={onChanged} field={field} />
    </AdminDataContext.Provider>
  )
  const { rerender } = render(ui(refresh))
  return { onChanged, rerender: (r: number) => rerender(ui(r)) }
}

describe('MapHistoryCard', () => {
  it('lists batches newest first with a summary and the actor', async () => {
    api.listMapHistory.mockResolvedValue([
      batch('b2', { action: 'confirm', actor: 'jane@example.org', count: 1, field_keys: ['tissue', 'unknown_key'] }),
      batch('b1'),
    ])
    renderCard()
    const items = await screen.findAllByTestId(/^batch-/)
    expect(items.map((i) => i.dataset.testid)).toEqual(['batch-b2', 'batch-b1'])
    expect(within(items[0]).getByText('confirmed 1 value in Tissue, unknown_key')).toBeTruthy()
    expect(within(items[0]).getByText(/jane@example.org/)).toBeTruthy()
    expect(within(items[1]).getByText('suggested 7 values in Disease')).toBeTruthy()
    expect(within(items[1]).getByText(/automatic/)).toBeTruthy()
  })

  it('names a constant set on Field mapping and offers no undo for it', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1', { action: 'constant', actor: 'jane@example.org', count: 2, field_keys: ['disease'] })])
    renderCard()
    const item = await screen.findByTestId('batch-b1')
    expect(within(item).getByText('set as a constant on Field mapping: 2 values in Disease')).toBeTruthy()
    expect((within(item).getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('expands a batch to its rows', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1', {
      count: 25,
      rows: [{ batch_id: 'b1', field: 'disease', value: 'lung ca', old_target: null, old_status: null, new_target: 'MONDO:1', new_status: 'suggested', action: 'suggest', actor: 'system', at: '2026-12-10T09:00:00' }],
    })])
    renderCard()
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
    expect(screen.getByText(/lung ca/)).toBeTruthy()
    expect(screen.getByText('MONDO:1')).toBeTruthy()
    expect(screen.getByText('and 24 more')).toBeTruthy()
  })

  it('undoes a batch after confirming, reports skipped values, and refreshes', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1')])
    api.undoBatch.mockResolvedValue({ batch_id: 'u1', applied: 6, skipped: [{ field: 'disease', value: 'x', reason: 'changed since' }] })
    const { onChanged } = renderCard()
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo batch' }))
    await waitFor(() => expect(api.undoBatch).toHaveBeenCalledWith('alpha', 'b1'))
    expect(await screen.findByText('1 value changed since — not undone')).toBeTruthy()
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    await waitFor(() => expect(api.listMapHistory).toHaveBeenCalledTimes(2))
  })

  it('shows batch times to the second, as restore compares them', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1', { at: '2026-12-10T09:00:07' })])
    renderCard()
    const item = await screen.findByTestId('batch-b1')
    const seconds = new Date(Date.UTC(2026, 11, 10, 9, 0, 7)).toLocaleTimeString(undefined, { timeStyle: 'medium' })
    expect(within(item).getByText(new RegExp(seconds))).toBeTruthy()
  })

  it('says what a restore left alone as not restored', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1')])
    api.restoreMap.mockResolvedValue({ batch_id: 'r1', applied: 2, skipped: [{ field: 'disease', value: 'x', reason: 'no longer allowed' }] })
    renderCard()
    await screen.findByTestId('batch-b1')
    fireEvent.click(screen.getByRole('button', { name: 'Restore map as of…' }))
    const modal = (await screen.findByText('Restore map', { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
    const picker = within(modal).getByPlaceholderText('Select date')
    fireEvent.mouseDown(picker)
    fireEvent.change(picker, { target: { value: '2026-12-10 09:30:00' } })
    fireEvent.keyDown(picker, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.click(within(modal).getByRole('button', { name: 'Restore' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Restore map' }))
    expect(await screen.findByText('1 value no longer allowed — not restored')).toBeTruthy()
  })

  it('loads more from the last batch time, and hides the button on a short page', async () => {
    const page = Array.from({ length: 50 }, (_, i) => batch(`b${i}`, { at: `2026-12-10T09:${String(59 - i).padStart(2, '0')}:00` }))
    api.listMapHistory.mockResolvedValueOnce(page).mockResolvedValueOnce([batch('older', { at: '2026-12-09T00:00:00' })])
    renderCard()
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getByTestId('batch-older')).toBeTruthy())
    expect(api.listMapHistory).toHaveBeenLastCalledWith('alpha', page[49].at)
    expect(screen.getAllByTestId(/^batch-/)).toHaveLength(51)
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('reloads when refresh changes', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1')])
    const { rerender } = renderCard()
    await screen.findByTestId('batch-b1')
    rerender(1)
    await waitFor(() => expect(api.listMapHistory).toHaveBeenCalledTimes(2))
  })

  it('restores the map as of a time for one field', async () => {
    api.listMapHistory.mockResolvedValue([batch('b1')])
    api.restoreMap.mockResolvedValue({ batch_id: 'r1', applied: 3, skipped: [] })
    const { onChanged } = renderCard()
    await screen.findByTestId('batch-b1')
    fireEvent.click(screen.getByRole('button', { name: 'Restore map as of…' }))
    const modal = (await screen.findByText('Restore map', { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
    const picker = within(modal).getByPlaceholderText('Select date')
    fireEvent.mouseDown(picker)
    fireEvent.change(picker, { target: { value: '2026-12-10 09:30:00' } })
    fireEvent.keyDown(picker, { key: 'Enter', code: 'Enter', keyCode: 13 })
    fireEvent.mouseDown(within(modal).getByLabelText('Field'))
    fireEvent.click(await screen.findByTitle('Tissue'))
    fireEvent.click(within(modal).getByRole('button', { name: 'Restore' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Restore map' }))
    await waitFor(() => expect(api.restoreMap).toHaveBeenCalled())
    const [slug, at, key] = api.restoreMap.mock.calls[0]
    expect(slug).toBe('alpha')
    expect(at).toBe(new Date(2026, 11, 10, 9, 30, 0).toISOString())
    expect(key).toBe('tissue')
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })
  it('starts restore at the given field', async () => {
    api.listMapHistory.mockResolvedValue([])
    renderCard(undefined, 0, 'tissue')
    fireEvent.click(screen.getByRole('button', { name: 'Restore map as of…' }))
    const modal = (await screen.findByText('Restore map', { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
    expect(within(modal).getByTitle('Tissue', { exact: true }).closest('.ant-select-content, .ant-select-selector, .ant-select')).toBeTruthy()
    expect(within(modal).queryByTitle('All fields')).toBeNull()
  })

  it('starts restore at All fields without a field, or with an unknown one', async () => {
    api.listMapHistory.mockResolvedValue([])
    renderCard(undefined, 0, 'nope')
    fireEvent.click(screen.getByRole('button', { name: 'Restore map as of…' }))
    const modal = (await screen.findByText('Restore map', { selector: '.ant-modal-title' })).closest('.ant-modal') as HTMLElement
    expect(within(modal).getByTitle('All fields')).toBeTruthy()
  })
})
