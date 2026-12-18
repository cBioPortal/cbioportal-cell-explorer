import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { datasetColumns, type DatasetRow } from './datasetColumns'
import { NO_FILTER } from './datasetGroups'
import type { Readiness } from './readiness'
import type { AdminDataset } from './types'

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const d = { slug: 'a', name: 'A', is_public: true, required_roles: [], metadata: null, bindings: [] } as unknown as AdminDataset
const row = { kind: 'item', item: { dataset: d }, group: { name: null } } as unknown as DatasetRow

const GIVEN: Readiness = {
  statuses: { explore: 'ready', metadata: 'mapped', chat: 'slow' },
  sections: [
    { key: 'explore', label: 'Ready', color: 'green', rows: [{ text: 'Opens in viewer', status: 'ok' }] },
    { key: 'metadata', label: 'Ontology mapped', color: 'green', rows: [] },
    { key: 'chat', label: 'Slow', color: 'gold', rows: [{ text: 'No strata tables', status: 'todo', tab: 'strata' }] },
  ],
  access: { text: 'Public', tab: 'overview' },
}

function Where() {
  const l = useLocation()
  return <div data-testid="location">{l.pathname + l.search}</div>
}

function renderCell(readinessOf = vi.fn(() => GIVEN)) {
  const cell = datasetColumns([], NO_FILTER, readinessOf).find((c) => c.key === 'readiness') as { render: (v: unknown, r: DatasetRow) => React.ReactNode }
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="*" element={<>{cell.render(null, row)}<Where /></>} />
      </Routes>
    </MemoryRouter>,
  )
  return readinessOf
}

describe('datasetColumns readiness cell', () => {
  it('reads each row from the readiness it is given, not working it out again', () => {
    const readinessOf = renderCell()
    expect(screen.getByRole('img', { name: 'Explore: Ready, Metadata: Ontology mapped, Chat: Slow' })).toBeTruthy()
    expect(readinessOf).toHaveBeenCalledWith(d)
  })

  it('clicking the dots opens the same sections as the dataset page', async () => {
    renderCell()
    fireEvent.click(screen.getByRole('button', { name: /^Readiness/ }))
    expect((await screen.findByTestId('readiness-section-chat')).textContent).toContain('No strata tables')
    expect(screen.getByTestId('readiness-section-explore').textContent).toContain('Opens in viewer')
  })

  it("a row in the popover opens that dataset's tab", async () => {
    renderCell()
    fireEvent.click(screen.getByRole('button', { name: /^Readiness/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'No strata tables' }))
    expect(screen.getByTestId('location').textContent).toBe('/admin/datasets/a?tab=strata')
  })
})
