import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ColumnsType } from 'antd/es/table'
import { afterEach, describe, expect, it } from 'vitest'
import CollectionGroupedTable, { type GroupedRow, type ItemGroup } from './CollectionGroupedTable'
import type { AdminDataset } from './types'

afterEach(cleanup)

type Item = { dataset: AdminDataset; note: string }

const item = (id: string, note = '') => ({ dataset: { id, name: id } as AdminDataset, note })

const GROUPS: ItemGroup<Item>[] = [
  { id: 'c2', name: 'Zeta', items: [item('z1'), item('z2')] },
  { id: 'c1', name: 'Alpha', items: [item('a1', 'first')] },
  { id: null, name: null, items: [item('loose')] },
]

const columns: ColumnsType<GroupedRow<Item>> = [
  { title: 'Dataset', key: 'name', render: (_, r) => (r.kind === 'item' ? r.item.dataset.name : null) },
  { title: 'Note', key: 'note', render: (_, r) => (r.kind === 'item' ? r.item.note : null) },
]

const headings = () => screen.getAllByTestId('collection-heading').map((h) => h.textContent)

describe('CollectionGroupedTable', () => {
  it('shows a heading per group in the given order, with counts', () => {
    render(<CollectionGroupedTable groups={GROUPS} columns={columns} />)
    expect(headings()).toEqual(['Zeta · 2 datasets', 'Alpha · 1 dataset', 'No collection · 1 dataset'])
  })

  it('starts with every group open, items under their heading', () => {
    render(<CollectionGroupedTable groups={GROUPS} columns={columns} />)
    const rows = screen.getAllByRole('row').map((r) => r.textContent)
    expect(rows.slice(1)).toEqual([
      'Zeta · 2 datasets',
      'z1',
      'z2',
      'Alpha · 1 dataset',
      'a1first',
      'No collection · 1 dataset',
      'loose',
    ])
  })

  it('folds a group by clicking its heading, and unfolds it again', () => {
    render(<CollectionGroupedTable groups={GROUPS} columns={columns} />)
    fireEvent.click(screen.getByText('Zeta · 2 datasets'))
    expect(screen.queryByText('z1')).toBeNull()
    expect(screen.queryByText('z2')).toBeNull()
    expect(screen.getByText('a1')).toBeTruthy()
    fireEvent.click(screen.getByText('Zeta · 2 datasets'))
    expect(screen.getByText('z1')).toBeTruthy()
  })

  it('renders a custom heading', () => {
    render(
      <CollectionGroupedTable
        groups={GROUPS}
        columns={columns}
        heading={(g) => <em data-testid="custom">{`${g.name ?? 'Loose'} (${g.items.length})`}</em>}
      />,
    )
    expect(screen.getAllByTestId('custom').map((h) => h.textContent)).toEqual(['Zeta (2)', 'Alpha (1)', 'Loose (1)'])
    expect(screen.queryByTestId('collection-heading')).toBeNull()
  })

  it('shades heading rows', () => {
    render(<CollectionGroupedTable groups={GROUPS} columns={columns} />)
    const row = screen.getByText('Alpha · 1 dataset').closest('tr') as HTMLElement
    expect(row.style.background).toBe('rgb(250, 250, 250)')
    expect((screen.getByText('a1').closest('tr') as HTMLElement).style.background).toBe('')
  })

  it('shows the empty text when there are no groups', () => {
    render(<CollectionGroupedTable groups={[]} columns={columns} emptyText="No datasets" />)
    expect(screen.getByText('No datasets')).toBeTruthy()
  })
})
