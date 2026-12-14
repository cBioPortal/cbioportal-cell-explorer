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
})
