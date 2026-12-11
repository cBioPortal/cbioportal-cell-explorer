import { useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StrataDiagram from './tabs/StrataDiagram'

afterEach(cleanup)

const strata = {
  schema_version: '1',
  atomic: { axes: ['cell_type', 'donor_id'], n_strata: 331 },
  coarse: [
    { slug: 'ct_donor', axes: ['cell_type', 'donor_id'], n_strata: 232 },
    { slug: 'donor', axes: ['donor_id'], n_strata: 22 },
    { slug: 'ct', axes: ['cell_type'], n_strata: 11 },
  ],
}

const box = (name: RegExp) => screen.getByLabelText(name)
const shortcutBoxes = () => within(screen.getByTestId('strata-diagram-shortcuts')).getAllByLabelText(/^Shortcut table/)

describe('StrataDiagram', () => {
  it('draws raw data → grouping table → shortcut tables with their sizes', () => {
    render(<StrataDiagram strata={strata} nObs={372619} nVars={20537} />)
    expect(screen.getByText('372,619 cells × 20,537 genes')).toBeTruthy()
    expect(within(box(/^Grouping table/)).getByText('cell_type · donor_id')).toBeTruthy()
    expect(within(box(/^Grouping table/)).getByText('331 rows')).toBeTruthy()
    // Single-column shortcuts first, smallest first; then multi-column ones.
    const shortcuts = shortcutBoxes()
    expect(shortcuts.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Shortcut table cell_type, 11 rows',
      'Shortcut table donor_id, 22 rows',
      'Shortcut table cell_type · donor_id, 232 rows',
    ])
  })

  it('labels every shortcut box as a shortcut table, like the grouping table box', () => {
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} />)
    const boxes = shortcutBoxes()
    boxes.forEach((b) => expect(within(b).getByText('Shortcut table')).toBeTruthy())
  })

  it('shows how many grouping-table rows are small, once the counts are known', () => {
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} smallRows={12} />)
    expect(within(box(/^Grouping table/)).getByText('331 rows · 12 under 10 cells')).toBeTruthy()
    cleanup()
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} />)
    expect(within(box(/^Grouping table/)).getByText('331 rows')).toBeTruthy()
  })

  it('shows structure only, without chat-usage labels (Chat query performance covers that)', () => {
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} />)
    expect(screen.queryByText(/used by chat/)).toBeNull()
  })

  it('selects a table when its box is clicked, and shows which is selected', () => {
    const onSelect = vi.fn()
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} selected="ct" onSelect={onSelect} />)
    expect(box(/cell_type, 11 rows/).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(box(/donor_id, 22 rows/))
    expect(onSelect).toHaveBeenCalledWith('donor')
    fireEvent.click(box(/^Grouping table/))
    expect(onSelect).toHaveBeenCalledWith('atomic')
  })

  it('has no buttons when nothing can be selected, and none for an "all cells" table', () => {
    render(<StrataDiagram strata={strata} nObs={1} nVars={1} />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    cleanup()
    const withAll = { ...strata, coarse: [...strata.coarse, { slug: 'all', axes: [], n_strata: 1 }] } as typeof strata
    render(<StrataDiagram strata={withAll} nObs={1} nVars={1} onSelect={() => {}} />)
    expect(screen.queryByRole('button', { name: /all cells/ })).toBeNull()
    expect(screen.getByRole('group', { name: /all cells/ })).toBeTruthy()
  })

  it('keeps keyboard focus on a box after it is selected', () => {
    function Harness() {
      const [sel, setSel] = useState('atomic')
      return <StrataDiagram strata={strata} nObs={1} nVars={1} selected={sel} onSelect={setSel} />
    }
    render(<Harness />)
    const donor = screen.getByRole('button', { name: /donor_id, 22 rows/ })
    donor.focus()
    fireEvent.click(donor)
    expect(document.activeElement).toBe(donor)
    expect(donor.getAttribute('aria-pressed')).toBe('true')
  })

  it('says when there are no shortcut tables, and that chat then skips strata', () => {
    render(<StrataDiagram strata={{ ...strata, coarse: [] }} nObs={1} nVars={1} />)
    expect(screen.getByText('No shortcut tables')).toBeTruthy()
    expect(screen.getByText(/chat doesn’t use strata without a shortcut table/)).toBeTruthy()
  })
})
