import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import GeneSearch from './tabs/GeneSearch'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const genes = { names: ['ENSG1', 'ENSG2', 'ENSG3'], symbols: ['MYCN', 'MYC', 'EPCAM'] }

const box = () => screen.getByRole('combobox', { name: 'Gene' })
const options = () => Array.from(document.querySelectorAll<HTMLElement>('.ant-select-dropdown .ant-select-item-option'))

describe('GeneSearch', () => {
  it('loads the gene list once, when first used', async () => {
    const load = vi.fn(async () => genes)
    render(<GeneSearch loadGenes={load} value={null} onChange={() => {}} />)
    expect(load).not.toHaveBeenCalled()
    fireEvent.focus(box())
    fireEvent.focus(box())
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1))
  })

  it('suggests genes whose symbol or ID contains what you type, like the viewer', async () => {
    render(<GeneSearch loadGenes={async () => genes} value={null} onChange={() => {}} />)
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: 'myc' } })
    await waitFor(() => expect(options().map((o) => o.textContent)).toEqual(['MYCN', 'MYC']))
    fireEvent.change(box(), { target: { value: 'ensg3' } })
    await waitFor(() => expect(options().map((o) => o.textContent)).toEqual(['EPCAM']))
  })

  it('keeps what you type while the gene list is still loading', async () => {
    let finish: (g: typeof genes) => void = () => {}
    render(<GeneSearch loadGenes={() => new Promise((r) => (finish = r))} value={null} onChange={() => {}} />)
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: 'e' } })
    expect(screen.getByText('Loading genes…')).toBeTruthy()
    fireEvent.change(box(), { target: { value: 'ep' } })
    fireEvent.change(box(), { target: { value: 'epc' } })
    finish(genes)
    await waitFor(() => expect(options().map((o) => o.textContent)).toEqual(['EPCAM']))
    expect((box() as HTMLInputElement).value).toBe('epc')
  })

  it('drops an earlier load error once the gene list loads', async () => {
    let calls = 0
    const load = vi.fn(async () => {
      if (calls++ === 0) throw new Error('store unreachable')
      return genes
    })
    render(<GeneSearch loadGenes={load} value={null} onChange={() => {}} />)
    fireEvent.focus(box())
    expect(await screen.findByText(/Gene list failed: store unreachable/)).toBeTruthy()
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: 'zzz' } })
    expect(await screen.findByText('No matching genes')).toBeTruthy()
    expect(screen.queryByText(/Gene list failed/)).toBeNull()
  })

  it('says when nothing matches', async () => {
    render(<GeneSearch loadGenes={async () => genes} value={null} onChange={() => {}} />)
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: 'zzz' } })
    expect(await screen.findByText('No matching genes')).toBeTruthy()
  })

  it('picks a gene straight away, with its index, symbol and ID', async () => {
    const onChange = vi.fn()
    render(<GeneSearch loadGenes={async () => genes} value={null} onChange={onChange} />)
    fireEvent.focus(box())
    fireEvent.change(box(), { target: { value: 'epc' } })
    await waitFor(() => expect(options()).toHaveLength(1))
    fireEvent.click(options()[0])
    expect(onChange).toHaveBeenCalledWith({ index: 2, id: 'ENSG3', label: 'EPCAM' })
  })

  it('shows the chosen gene as a tag that clears it', () => {
    const onChange = vi.fn()
    const { container } = render(
      <GeneSearch loadGenes={async () => genes} value={{ index: 0, id: 'ENSG1', label: 'MYCN' }} onChange={onChange} />,
    )
    expect(screen.getByText('MYCN')).toBeTruthy()
    fireEvent.click(container.querySelector('.ant-tag-close-icon')!)
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
