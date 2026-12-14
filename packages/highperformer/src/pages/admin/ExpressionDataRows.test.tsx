import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ setDescriptor: vi.fn(), clearDescriptor: vi.fn(), error: vi.fn() }))
vi.mock('./descriptorsApi', () => ({ setDescriptor: m.setDescriptor, clearDescriptor: m.clearDescriptor }))
vi.mock('antd', async (orig) => ({ ...(await orig<typeof import('antd')>()), message: { error: m.error, success: vi.fn() } }))

import { Card, Descriptions } from 'antd'
import { useExpressionDataRows } from './ExpressionDataRows'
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

function Harness({ store, onChanged }: { store: AdminStore; onChanged: (s: AdminStore) => void }) {
  const { items, editButton } = useExpressionDataRows('alpha', store, onChanged)
  return (
    <Card extra={editButton}>
      <Descriptions column={1} items={items} />
    </Card>
  )
}
const show = (store: AdminStore, onChanged: (s: AdminStore) => void = vi.fn()) => render(<Harness store={store} onChanged={onChanged} />)
const edit = () => fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
const row = (label: string) => screen.getByText(label).closest('.ant-descriptions-item') as HTMLElement
const plain = () => mk({ detected: d(), overrides: {}, effective: d() })

describe('ExpressionDataRows', () => {
  it('shows readable values and provenance, help only in tooltips', () => {
    show(mk({ detected: d(), overrides: { x_value_type: 'normalized' }, effective: d({ x_value_type: 'normalized' }) }))
    expect(within(row('Expression values')).getByText('Normalized (not log)')).toBeTruthy()
    expect(within(row('Expression values')).getByText('Set by admin')).toBeTruthy()
    expect(within(row('Expression values')).getByText('auto-detected: Raw counts')).toBeTruthy()
    expect(screen.queryByText(/Type of values stored in the expression matrix/)).toBeNull()
    expect(within(row('Gene names from')).getByText('feature_name').tagName).toBe('CODE')
    expect(within(row('Gene names from')).getByText('· auto-detected')).toBeTruthy()
    expect(within(row('Gene IDs')).getByText('Ensembl')).toBeTruthy()
    expect(within(row('Gene annotation')).getByText('CELLxGENE schema 5.0.0')).toBeTruthy()
    expect(screen.queryByText(/escriptors/)).toBeNull()
  })

  it('shows the help text in a tooltip on hover of the label icon', async () => {
    show(plain())
    fireEvent.mouseEnter(screen.getByLabelText('About Gene annotation'))
    expect(await screen.findByText('Gene annotation release to which the gene identifiers refer.')).toBeTruthy()
  })

  it('shows the var index label for a null gene symbol column', () => {
    show(mk({ detected: d(), overrides: {}, effective: d({ gene_symbol_column: null }) }))
    expect(within(row('Gene names from')).getByText('Gene IDs (var index)')).toBeTruthy()
  })

  it('says not detected yet when never harvested with descriptors', () => {
    show(mk({ detected: null, overrides: {}, effective: d({ x_value_type: 'unknown' }) }))
    expect(within(row('Expression values')).getByText('Unknown')).toBeTruthy()
    expect(within(row('Expression values')).getByText('· not detected yet — refresh metadata')).toBeTruthy()
  })

  it('says auto-detected: not yet for an override without detection', () => {
    show(mk({ detected: null, overrides: { gene_id_type: 'other' }, effective: d({ gene_id_type: 'other' }) }))
    expect(within(row('Gene IDs')).getByText('auto-detected: not yet')).toBeTruthy()
  })

  it('shows a refresh hint and no Edit without descriptors', () => {
    show(mk(null))
    expect(screen.getAllByText('— refresh metadata to detect')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('Edit switches to controls with readable options and Done switches back', async () => {
    show(plain())
    expect(screen.queryByRole('combobox')).toBeNull()
    edit()
    expect(screen.getAllByRole('combobox')).toHaveLength(3)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Expression values' }))
    expect(await screen.findByText('Scaled (z-scores)', { selector: '.ant-select-item-option-content' })).toBeTruthy()
    expect(screen.queryByText('Unknown', { selector: '.ant-select-item-option-content' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('gene names offers var columns plus the var index; index saves null', async () => {
    const updated = mk({ detected: d(), overrides: { gene_symbol_column: null }, effective: d({ gene_symbol_column: null }) })
    m.setDescriptor.mockResolvedValue(updated)
    const onChanged = vi.fn()
    show(plain(), onChanged)
    edit()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Gene names from' }))
    expect((await screen.findAllByText('gene_symbol')).length).toBeGreaterThan(0)
    fireEvent.click((await screen.findAllByText('Gene IDs (var index)')).at(-1) as HTMLElement)
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_symbol_column', null))
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated))
  })

  it('expression values select saves a domain value', async () => {
    m.setDescriptor.mockResolvedValue(plain())
    show(plain())
    edit()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Expression values' }))
    fireEvent.click(await screen.findByText('Log-normalized', { selector: '.ant-select-item-option-content' }))
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'x_value_type', 'log_normalized'))
  })

  it('gene annotation saves on Enter', async () => {
    m.setDescriptor.mockResolvedValue(plain())
    show(plain())
    edit()
    const input = screen.getByRole('textbox', { name: 'Gene annotation' })
    fireEvent.change(input, { target: { value: 'cellxgene:6.0.0' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(m.setDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_reference', 'cellxgene:6.0.0'))
  })

  it('Reset appears only for overridden rows while editing and clears the override', async () => {
    const updated = plain()
    m.clearDescriptor.mockResolvedValue(updated)
    const onChanged = vi.fn()
    show(mk({ detected: d(), overrides: { gene_id_type: 'other' }, effective: d({ gene_id_type: 'other' }) }), onChanged)
    expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull()
    edit()
    expect(screen.getAllByRole('button', { name: /^Reset / })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reset Gene IDs' }))
    await waitFor(() => expect(m.clearDescriptor).toHaveBeenCalledWith('alpha', 's1', 'gene_id_type'))
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated))
  })

  it('a rejected save shows the detail and leaves the value', async () => {
    m.setDescriptor.mockRejectedValue(new Error("var column 'x' not in this store"))
    const onChanged = vi.fn()
    show(plain(), onChanged)
    edit()
    const input = screen.getByRole('textbox', { name: 'Gene annotation' })
    fireEvent.change(input, { target: { value: 'bad' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("var column 'x' not in this store"))
    expect(onChanged).not.toHaveBeenCalled()
    expect((screen.getByRole('textbox', { name: 'Gene annotation' }) as HTMLInputElement).value).toBe('cellxgene:5.0.0')
  })

  it('disables every control while a save is in flight, then re-enables', async () => {
    let resolve!: (s: AdminStore) => void
    m.setDescriptor.mockReturnValue(new Promise<AdminStore>((r) => (resolve = r)))
    const store = mk({ detected: d(), overrides: { gene_id_type: 'other' }, effective: d({ gene_id_type: 'other' }) })
    show(store)
    edit()
    const ref = () => screen.getByRole('textbox', { name: 'Gene annotation' }) as HTMLInputElement
    fireEvent.change(ref(), { target: { value: 'cellxgene:6.0.0' } })
    fireEvent.keyDown(ref(), { key: 'Enter', keyCode: 13 })
    await waitFor(() => expect(ref().disabled).toBe(true))
    expect(screen.getByRole('combobox', { name: 'Expression values' }).hasAttribute('disabled')).toBe(true)
    expect((screen.getByRole('button', { name: 'Reset Gene IDs' }) as HTMLButtonElement).disabled).toBe(true)
    resolve(store)
    await waitFor(() => expect(ref().disabled).toBe(false))
    expect(screen.getByRole('combobox', { name: 'Expression values' }).hasAttribute('disabled')).toBe(false)
  })
})
