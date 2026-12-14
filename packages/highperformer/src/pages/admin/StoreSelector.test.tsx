import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StoreSelector from './StoreSelector'
import type { AdminStore } from './storesApi'

afterEach(cleanup)

const store = (o: Partial<AdminStore>) => ({ id: 's', path: 'p.zarr', label: null, is_active: false, ...o }) as AdminStore
const active = store({ id: 'a', path: 'active.zarr', label: 'v1', is_active: true })
const inactive = store({ id: 'b', path: 'new.zarr' })

describe('StoreSelector', () => {
  it('defaults to the active store', () => {
    render(<StoreSelector stores={[active, inactive]} selectedId="a" onSelect={() => {}} />)
    expect(screen.getByText('v1 (active)')).toBeTruthy()
  })

  it('lists inactive stores with (inactive)', () => {
    const onSelect = vi.fn()
    render(<StoreSelector stores={[active, inactive]} selectedId="a" onSelect={onSelect} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    fireEvent.click(screen.getByText('new.zarr (inactive)'))
    expect(onSelect).toHaveBeenCalledWith('b')
  })

  it('names an unlabelled store by its last path segment, full path as tooltip', () => {
    const nested = store({ id: 'c', path: 'atlases/crc/2026-12/crc_v2.zarr' })
    render(<StoreSelector stores={[active, nested]} selectedId="a" onSelect={() => {}} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    const option = screen.getByText('crc_v2.zarr (inactive)')
    expect(option.closest('[title]')?.getAttribute('title')).toBe('atlases/crc/2026-12/crc_v2.zarr')
    expect(screen.queryByText(/atlases\/crc/)).toBeNull()
  })

  it('keeps the selector narrow', () => {
    const { container } = render(<StoreSelector stores={[active, inactive]} selectedId="a" onSelect={() => {}} />)
    expect((container.querySelector('.ant-select') as HTMLElement).style.maxWidth).toBe('320px')
  })
})
