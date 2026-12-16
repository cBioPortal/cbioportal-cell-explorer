import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StoreSelector from './StoreSelector'
import type { StageInfo } from './storeStage'
import type { AdminStore } from './storesApi'

afterEach(cleanup)

const store = (o: Partial<AdminStore>) => ({ id: 's', path: 'p.zarr', label: null, version: 1, is_active: false, last_live_at: null, ...o }) as AdminStore
const live = store({ id: 'a', path: 'active.zarr', version: 1, is_active: true })
const draft = store({ id: 'b', path: 'new.zarr', version: 2, label: 'example' })
const stages: Record<string, StageInfo> = { a: { stage: 'live', notReady: [] }, b: { stage: 'draft', notReady: ['Not harvested'] } }

describe('StoreSelector', () => {
  it('names the live store by version and stage', () => {
    render(<StoreSelector stores={[live, draft]} stages={stages} selectedId="a" onSelect={() => {}} />)
    expect(screen.getByText('v1 · Live')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Version' })).toBeTruthy()
  })

  it('lists the other versions with their stage and label', () => {
    const onSelect = vi.fn()
    render(<StoreSelector stores={[live, draft]} stages={stages} selectedId="a" onSelect={onSelect} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    fireEvent.click(screen.getByText('v2 · Draft · example'))
    expect(onSelect).toHaveBeenCalledWith('b')
    expect(screen.queryByText(/active/)).toBeNull()
  })

  it('keeps the full path as the tooltip', () => {
    const nested = store({ id: 'c', version: 3, path: 'atlases/crc/2026-12/crc_v2.zarr' })
    render(<StoreSelector stores={[live, nested]} stages={{ ...stages, c: { stage: 'ready', notReady: [] } }} selectedId="a" onSelect={() => {}} />)
    fireEvent.mouseDown(screen.getByRole('combobox'))
    const option = screen.getByText('v3 · Ready')
    expect(option.closest('[title]')?.getAttribute('title')).toBe('atlases/crc/2026-12/crc_v2.zarr')
  })

  it('keeps the selector narrow', () => {
    const { container } = render(<StoreSelector stores={[live, draft]} stages={stages} selectedId="a" onSelect={() => {}} />)
    expect((container.querySelector('.ant-select') as HTMLElement).style.maxWidth).toBe('320px')
  })
})
