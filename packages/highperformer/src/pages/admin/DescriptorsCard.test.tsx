import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ setDescriptor: vi.fn(), clearDescriptor: vi.fn(), error: vi.fn() }))
vi.mock('./descriptorsApi', () => ({ setDescriptor: m.setDescriptor, clearDescriptor: m.clearDescriptor }))
vi.mock('antd', async (orig) => ({ ...(await orig<typeof import('antd')>()), message: { error: m.error, success: vi.fn() } }))

import DescriptorsCard from './DescriptorsCard'
import type { AdminStore } from './storesApi'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))
afterEach(cleanup)

const d = (o = {}) => ({ x_value_type: 'raw_counts', gene_symbol_column: 'feature_name', gene_id_type: 'ensembl', gene_reference: 'cellxgene:5.0.0', ...o })
const mk = (descriptors: unknown, var_columns = ['feature_name', 'gene_symbol']) =>
  ({ id: 's1', metadata: { var_columns }, descriptors }) as unknown as AdminStore

const row = (label: string) => screen.getByText(label).closest('tr') as HTMLElement

describe('DescriptorsCard', () => {
  it('shows effective, detected and Overridden per row', () => {
    const store = mk({ detected: d(), overrides: { x_value_type: 'normalized' }, effective: d({ x_value_type: 'normalized' }) })
    render(<DescriptorsCard slug="alpha" store={store} onChanged={vi.fn()} />)
    for (const l of ['Value type', 'Gene symbol column', 'Gene ID type', 'Gene reference']) expect(screen.getByText(l)).toBeTruthy()
    expect(within(row('Value type')).getByText('Overridden')).toBeTruthy()
    expect(within(row('Value type')).getByText(/detected: raw_counts/)).toBeTruthy()
    expect(within(row('Gene ID type')).queryByText('Overridden')).toBeNull()
    expect(within(row('Gene ID type')).queryByRole('button', { name: 'Reset' })).toBeNull()
    expect(within(row('Value type')).getByRole('button', { name: 'Reset' })).toBeTruthy()
  })

  it('says not detected yet when never harvested with descriptors', () => {
    render(<DescriptorsCard slug="alpha" store={mk({ detected: null, overrides: {}, effective: d({ x_value_type: 'unknown' }) })} onChanged={vi.fn()} />)
    expect(within(row('Value type')).getByText(/not detected yet — refresh metadata/)).toBeTruthy()
  })

  it('shows a refresh hint and no controls without descriptors', () => {
    render(<DescriptorsCard slug="alpha" store={mk(null)} onChanged={vi.fn()} />)
    expect(screen.getByText('No metadata for this store — refresh metadata')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('gene symbol column offers var columns plus the var index; index saves null', async () => {
    const updated = mk({ detected: d(), overrides: { gene_symbol_column: null }, effective: d({ gene_symbol_column: null }) })
    m.setDescriptor.mockResolvedValue(updated)
    const onChanged = vi.fn()
    render(<DescriptorsCard slug="alpha" store={mk({ detected: d(), overrides: {}, effective: d() })} onChanged={onChanged} />)
    fireEvent.mouseDown(within(row('Gene symbol column')).getByRole('combobox'))
    expect((await screen.findAllByText('gene_symbol')).length).toBeGreaterThan(0)
    fireEvent.click((await screen.findAllByText('var index (var_names)')).at(-1) as HTMLElement)
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_symbol_column', null))
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated))
  })

  it('value type select saves a domain value', async () => {
    m.setDescriptor.mockResolvedValue(mk({ detected: d(), overrides: {}, effective: d() }))
    render(<DescriptorsCard slug="alpha" store={mk({ detected: d(), overrides: {}, effective: d() })} onChanged={vi.fn()} />)
    fireEvent.mouseDown(within(row('Value type')).getByRole('combobox'))
    fireEvent.click(await screen.findByText('log_normalized', { selector: '.ant-select-item-option-content' }))
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'x_value_type', 'log_normalized'))
  })

  it('gene reference saves on Enter', async () => {
    m.setDescriptor.mockResolvedValue(mk({ detected: d(), overrides: {}, effective: d() }))
    render(<DescriptorsCard slug="alpha" store={mk({ detected: d(), overrides: {}, effective: d() })} onChanged={vi.fn()} />)
    const input = within(row('Gene reference')).getByRole('textbox')
    fireEvent.change(input, { target: { value: 'cellxgene:6.0.0' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_reference', 'cellxgene:6.0.0'))
  })

  it('Reset clears the override', async () => {
    const updated = mk({ detected: d(), overrides: {}, effective: d() })
    m.clearDescriptor.mockResolvedValue(updated)
    const onChanged = vi.fn()
    render(<DescriptorsCard slug="alpha" store={mk({ detected: d(), overrides: { gene_id_type: 'other' }, effective: d({ gene_id_type: 'other' }) })} onChanged={onChanged} />)
    fireEvent.click(within(row('Gene ID type')).getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(m.clearDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_id_type'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated))
  })

  it('a rejected save shows the detail and leaves the value', async () => {
    m.setDescriptor.mockRejectedValue(new Error("var column 'x' not in this store"))
    const onChanged = vi.fn()
    render(<DescriptorsCard slug="alpha" store={mk({ detected: d(), overrides: {}, effective: d() })} onChanged={onChanged} />)
    const input = within(row('Gene reference')).getByRole('textbox')
    fireEvent.change(input, { target: { value: 'bad' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("var column 'x' not in this store"))
    expect(onChanged).not.toHaveBeenCalled()
    expect((within(row('Gene reference')).getByRole('textbox') as HTMLInputElement).value).toBe('cellxgene:5.0.0')
  })

  it('disables every row while a save is in flight, then re-enables', async () => {
    let resolve!: (s: AdminStore) => void
    m.setDescriptor.mockReturnValue(new Promise<AdminStore>((r) => (resolve = r)))
    const store = mk({ detected: d(), overrides: { gene_id_type: 'other' }, effective: d({ gene_id_type: 'other' }) })
    render(<DescriptorsCard slug="alpha" store={store} onChanged={vi.fn()} />)
    const ref = () => within(row('Gene reference')).getByRole('textbox') as HTMLInputElement
    fireEvent.change(ref(), { target: { value: 'cellxgene:6.0.0' } })
    fireEvent.keyDown(ref(), { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(ref().disabled).toBe(true))
    expect(within(row('Value type')).getByRole('combobox').hasAttribute('disabled')).toBe(true)
    expect((within(row('Gene ID type')).getByRole('button', { name: 'Reset' }) as HTMLButtonElement).disabled).toBe(true)
    resolve(store)
    await waitFor(() => expect(ref().disabled).toBe(false))
    expect(within(row('Value type')).getByRole('combobox').hasAttribute('disabled')).toBe(false)
  })
})
