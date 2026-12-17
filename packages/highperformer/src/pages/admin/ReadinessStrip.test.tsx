import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ReadinessStrip from './ReadinessStrip'
import type { ReadinessItem } from './readiness'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const missing = { text: 'Tissue: no column assigned', tab: 'fields' as const, field: 'tissue' }
const level: ReadinessItem = {
  key: 'level', status: 'warn', text: 'Readiness: Opens in viewer', tab: 'fields',
  ladder: [
    { level: 'explorable', label: 'Opens in viewer', meaning: 'Harvested, with cells.', reached: true, missing: [] },
    { level: 'described', label: 'Core fields linked', meaning: 'Cell type linked.', reached: false, missing: [missing] },
    { level: 'harmonised', label: 'Ontology mapped', meaning: 'Every value confirmed.', reached: false, missing: [] },
  ],
}
const access: ReadinessItem = { key: 'access', status: 'info', text: 'Public', tab: 'overview' }

describe('ReadinessStrip', () => {
  it('clicking the level chip shows the ladder', async () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip items={[level, access]} onOpen={onOpen} />)
    fireEvent.click(screen.getByText('Readiness: Opens in viewer'))
    const ladder = await screen.findByTestId('level-ladder')
    expect(ladder.textContent).toContain('Core fields linked')
    expect(ladder.textContent).toContain('Cell type linked.')
    expect(ladder.textContent).toContain('Ontology mapped')
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('a missing item opens its tab and closes the ladder', async () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip items={[level]} onOpen={onOpen} />)
    fireEvent.click(screen.getByText('Readiness: Opens in viewer'))
    fireEvent.click(await screen.findByRole('button', { name: 'Tissue: no column assigned' }))
    expect(onOpen).toHaveBeenCalledWith('fields', undefined, 'tissue')
    await waitFor(() => expect(document.querySelector('.ant-popover:not(.ant-popover-hidden) [data-testid="level-ladder"]')).toBeNull())
  })

  it('a step that is partly done shows how far along it is', async () => {
    const partial: ReadinessItem = {
      ...level,
      ladder: level.ladder!.map((st) => (st.level === 'described' ? { ...st, progress: { done: 5, total: 6 } } : st)),
    }
    render(<ReadinessStrip items={[partial]} onOpen={vi.fn()} />)
    fireEvent.click(screen.getByText('Readiness: Opens in viewer'))
    const ladder = await screen.findByTestId('level-ladder')
    expect(ladder.textContent).toContain('Core fields linked · 5 of 6 done')
    expect(screen.getByRole('img', { name: '5 of 6 done' })).toBeTruthy()
  })

  it('Enter opens the ladder', async () => {
    render(<ReadinessStrip items={[level]} onOpen={vi.fn()} />)
    fireEvent.keyDown(screen.getByText('Readiness: Opens in viewer'), { key: 'Enter' })
    expect(await screen.findByTestId('level-ladder')).toBeTruthy()
  })

  it('other chips still open their tab', () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip items={[level, access]} onOpen={onOpen} />)
    fireEvent.click(screen.getByText('Public'))
    expect(onOpen).toHaveBeenCalledWith('overview', undefined)
  })
})
