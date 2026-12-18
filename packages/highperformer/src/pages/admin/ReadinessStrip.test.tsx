import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ReadinessStrip from './ReadinessStrip'
import type { Readiness } from './readiness'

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
const READINESS: Readiness = {
  statuses: { explore: 'ready', metadata: 'not-linked', chat: 'slow' },
  sections: [
    { key: 'explore', label: 'Ready', color: 'green', rows: [{ text: 'Harvested 2 days ago', status: 'ok', tab: 'overview' }, { text: 'Opens in viewer', status: 'ok' }] },
    {
      key: 'metadata', label: 'Not linked', color: 'grey', rows: [],
      ladder: [
        { level: 'described', label: 'Core fields linked', meaning: 'Cell type linked.', reached: false, missing: [missing] },
        { level: 'harmonised', label: 'Ontology mapped', meaning: 'Every value confirmed.', reached: false, missing: [] },
      ],
    },
    {
      key: 'chat', label: 'Slow', color: 'gold', note: 'Chat works, but big questions scan all cells.',
      rows: [{ text: 'Chat on', status: 'info', tab: 'overview' }, { text: 'No strata tables', status: 'todo', tab: 'strata' }],
    },
  ],
  access: { text: 'Public', tab: 'overview' },
}

const chip = () => screen.getByRole('button', { name: /^Readiness/ })

describe('ReadinessStrip', () => {
  it('one chip with the dots; clicking it shows the three sections', async () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip readiness={READINESS} onOpen={onOpen} />)
    expect(within(chip()).getByRole('img', { name: 'Explore: Ready, Metadata: Not linked, Chat: Slow' })).toBeTruthy()
    fireEvent.click(chip())
    const explore = await screen.findByTestId('readiness-section-explore')
    expect(explore.textContent).toContain('Explore')
    expect(explore.textContent).toContain('Ready')
    expect(explore.textContent).toContain('Opens in viewer')
    expect(screen.getByTestId('readiness-section-metadata').textContent).toContain('Core fields linked')
    expect(screen.getByTestId('readiness-section-chat').textContent).toContain('Chat works, but big questions scan all cells.')
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('step explanations sit behind a "?" instead of in the popover text', async () => {
    render(<ReadinessStrip readiness={READINESS} onOpen={vi.fn()} />)
    fireEvent.click(chip())
    const ladder = await screen.findByTestId('level-ladder')
    expect(ladder.textContent).not.toContain('Cell type linked.')
    fireEvent.mouseOver(within(ladder).getByRole('img', { name: 'About Core fields linked' }))
    expect(await screen.findByText('Cell type linked.')).toBeTruthy()
  })

  it('a missing ladder item opens its tab and closes the popover', async () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip readiness={READINESS} onOpen={onOpen} />)
    fireEvent.click(chip())
    fireEvent.click(await screen.findByRole('button', { name: 'Tissue: no column assigned' }))
    expect(onOpen).toHaveBeenCalledWith('fields', undefined, 'tissue')
    await waitFor(() => expect(document.querySelector('.ant-popover:not(.ant-popover-hidden) [data-testid="readiness-section-explore"]')).toBeNull())
  })

  it('a row with a tab opens it', async () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip readiness={READINESS} onOpen={onOpen} />)
    fireEvent.click(chip())
    fireEvent.click(await screen.findByRole('button', { name: 'No strata tables' }))
    expect(onOpen).toHaveBeenCalledWith('strata', undefined, undefined)
  })

  it('a step that is partly done shows how far along it is', async () => {
    const partial: Readiness = {
      ...READINESS,
      sections: READINESS.sections.map((s) =>
        s.key === 'metadata' ? { ...s, ladder: s.ladder!.map((st) => (st.level === 'described' ? { ...st, progress: { done: 5, total: 6 } } : st)) } : s,
      ),
    }
    render(<ReadinessStrip readiness={partial} onOpen={vi.fn()} />)
    fireEvent.click(chip())
    const ladder = await screen.findByTestId('level-ladder')
    expect(ladder.textContent).toContain('Core fields linked · 5 of 6 done')
    expect(screen.getByRole('img', { name: '5 of 6 done' })).toBeTruthy()
  })

  it('Enter opens the popover', async () => {
    render(<ReadinessStrip readiness={READINESS} onOpen={vi.fn()} />)
    fireEvent.keyDown(chip(), { key: 'Enter' })
    expect(await screen.findByTestId('readiness-section-chat')).toBeTruthy()
  })

  it('the access label opens Overview', () => {
    const onOpen = vi.fn()
    render(<ReadinessStrip readiness={READINESS} onOpen={onOpen} />)
    fireEvent.click(screen.getByText('Public'))
    expect(onOpen).toHaveBeenCalledWith('overview')
  })
})
