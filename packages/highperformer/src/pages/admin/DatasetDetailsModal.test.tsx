import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import DatasetDetailsModal from './DatasetDetailsModal'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'

const save = vi.hoisted(() => ({ impl: (() => Promise.resolve(undefined)) as () => Promise<unknown> }))
const updateDataset = vi.hoisted(() => vi.fn())
vi.mock('./saveDataset', () => ({
  updateDataset: (...args: unknown[]) => {
    updateDataset(...args)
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
  updateDataset.mockReset()
  save.impl = () => Promise.resolve({ ...dataset, name: 'saved' })
})

const dataset = {
  id: 'i', slug: 'alpha', name: 'Coll One — All Cells', collection_id: 'c1', description: 'Old text',
} as unknown as AdminDataset

function Harness() {
  const [open, setOpen] = useState(true)
  const [saving, setSavingSet] = useState(new Set<string>())
  const setSaving = (slug: string, on: boolean) =>
    setSavingSet((prev) => {
      const next = new Set(prev)
      if (on) next.add(slug)
      else next.delete(slug)
      return next
    })
  return (
    <AdminDataContext.Provider
      value={{
        saving,
        setSaving,
        replaceDataset: () => {},
        collections: [{ id: 'c1', name: 'Coll One', slug: 'coll-one' }, { id: 'c2', name: 'Coll Two', slug: 'coll-two' }],
      } as unknown as AdminData}
    >
      <button onClick={() => setOpen(true)}>reopen</button>
      <DatasetDetailsModal dataset={dataset} open={open} onClose={() => setOpen(false)} />
    </AdminDataContext.Provider>
  )
}

const dialog = () => screen.getByRole('dialog', { name: 'Edit dataset' })
const field = (label: string) => within(dialog()).getByLabelText(label) as HTMLInputElement

describe('DatasetDetailsModal', () => {
  it('opens with the saved name, collection and description, slug read-only', () => {
    render(<Harness />)
    expect(field('Name').value).toBe('Coll One — All Cells')
    expect(within(dialog()).getByTitle('Coll One')).toBeTruthy()
    expect(field('Description').value).toBe('Old text')
    expect(within(dialog()).getByText('alpha')).toBeTruthy()
    expect(within(dialog()).getByText("Used in links. It can't be changed.")).toBeTruthy()
  })

  it('saves all three in one update', async () => {
    render(<Harness />)
    fireEvent.change(field('Name'), { target: { value: '  Coll One — Every Cell ' } })
    fireEvent.change(field('Description'), { target: { value: 'New text' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(updateDataset).toHaveBeenCalledWith('alpha', { name: 'Coll One — Every Cell', collection_id: 'c1', description: 'New text' }),
    )
    expect(updateDataset).toHaveBeenCalledTimes(1)
  })

  it("blank name can't be saved", async () => {
    render(<Harness />)
    fireEvent.change(field('Name'), { target: { value: '   ' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }))
    expect(await within(dialog()).findByText('Name is required')).toBeTruthy()
    expect(updateDataset).not.toHaveBeenCalled()
  })

  it('empty description saves as null', async () => {
    render(<Harness />)
    fireEvent.change(field('Description'), { target: { value: '  ' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(updateDataset).toHaveBeenCalledWith('alpha', { name: 'Coll One — All Cells', collection_id: 'c1', description: null }),
    )
  })

  it('a cancelled edit is gone when reopened', async () => {
    render(<Harness />)
    fireEvent.change(field('Name'), { target: { value: 'Unsaved' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit dataset' })).toBeNull())
    fireEvent.click(screen.getByText('reopen'))
    await screen.findByRole('dialog', { name: 'Edit dataset' })
    expect(field('Name').value).toBe('Coll One — All Cells')
  })

  it('a failed save shows the error in the dialog and keeps it open', async () => {
    save.impl = () => Promise.reject(new Error('Name already taken'))
    render(<Harness />)
    fireEvent.change(field('Name'), { target: { value: 'Other' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }))
    expect(await within(dialog()).findByText('Name already taken')).toBeTruthy()
    expect(field('Name').value).toBe('Other')
  })

  it("can't be closed while saving, so a failed save still shows its error", async () => {
    let fail: (e: Error) => void = () => {}
    save.impl = () => new Promise((_, reject) => { fail = reject })
    render(<Harness />)
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateDataset).toHaveBeenCalled())
    expect(within(dialog()).queryByRole('button', { name: 'Close' })).toBeNull()
    fireEvent.keyDown(dialog(), { key: 'Escape' })
    fail(new Error('Name already taken'))
    expect(await within(dialog()).findByText('Name already taken')).toBeTruthy()
  })
})
