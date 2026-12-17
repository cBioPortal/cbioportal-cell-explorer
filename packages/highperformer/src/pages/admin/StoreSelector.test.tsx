import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StoreSelector from './StoreSelector'
import type { AdminStore } from './storesApi'

afterEach(cleanup)

const store = (o: Partial<AdminStore>) => ({ id: 's', path: 'p.zarr', label: null, version: 1, is_active: false, last_live_at: null, ...o }) as AdminStore
const live = store({ id: 'a', path: 'group/active.zarr', version: 1, is_active: true })
const draft = store({ id: 'b', path: 'group/new.zarr', version: 2, label: 'example' })

describe('StoreSelector', () => {
  it('shows the picked version as number and file name only; the list tags the live one', () => {
    render(<StoreSelector stores={[live, draft]} selectedId="a" onSelect={() => {}} />)
    const picker = screen.getByRole('combobox', { name: 'Version' }).closest('.ant-select') as HTMLElement
    expect(within(picker).getByText('1 · active.zarr')).toBeTruthy()
    expect(within(picker).queryByText('Live')).toBeNull()
    fireEvent.mouseDown(screen.getByRole('combobox'))
    expect(within(document.querySelector('.ant-select-dropdown') as HTMLElement).getByText('Live')).toBeTruthy()
  })

  it('lists other versions by number and label, with no stage', () => {
    const onSelect = vi.fn()
    render(<StoreSelector stores={[live, draft]} selectedId="a" onSelect={onSelect} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    fireEvent.click(screen.getByText('2 · example'))
    expect(onSelect).toHaveBeenCalledWith('b')
    expect(screen.queryByText(/Ready|Draft|inactive/)).toBeNull()
  })

  it('keeps the full path as the tooltip', () => {
    render(<StoreSelector stores={[live, draft]} selectedId="a" onSelect={() => {}} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    expect(screen.getByText('2 · example').closest('[title]')?.getAttribute('title')).toBe('group/new.zarr')
  })
})
