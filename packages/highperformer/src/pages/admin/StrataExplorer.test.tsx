import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import StrataExplorer from './tabs/StrataExplorer'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const axes = ['cell_type', 'donor']
const counts = {
  stratumKeys: [['T', 'd1'], ['T', 'd2'], ['B', 'd1']],
  nCells: new Int32Array([100, 4, 60]),
}

const rows = () => within(screen.getByTestId('strata-explorer')).getAllByRole('row').slice(1)
const rowText = (label: string) => screen.getByText(label).closest('tr')!

describe('StrataExplorer', () => {
  it('shows the first column’s groups, biggest first, with totals and small-group warnings', () => {
    render(<StrataExplorer axes={axes} counts={counts} />)
    expect(rows().map((r) => r.textContent)).toEqual([
      expect.stringContaining('T'),
      expect.stringContaining('B'),
    ])
    const t = rowText('T')
    expect(within(t).getByText('104')).toBeTruthy()
    expect(within(t).getByText(/1 under 10 cells/)).toBeTruthy()
  })

  it('expands a group into the next column', () => {
    render(<StrataExplorer axes={axes} counts={counts} />)
    fireEvent.click(within(rowText('T')).getByRole('button', { name: /expand/i }))
    expect(screen.getByText('d2')).toBeTruthy()
    expect(within(rowText('d2')).getByText('4')).toBeTruthy()
  })

  it('can start from another column', () => {
    render(<StrataExplorer axes={axes} counts={counts} />)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Start with' }))
    fireEvent.click(screen.getByTitle('donor'))
    expect(rows()[0].textContent).toContain('d1')
    expect(within(rowText('d1')).getByText('160')).toBeTruthy()
  })

  it('shows loading until counts arrive', () => {
    render(<StrataExplorer axes={axes} counts={null} />)
    expect(screen.getByTestId('strata-explorer').querySelector('.ant-spin')).toBeTruthy()
  })
})
