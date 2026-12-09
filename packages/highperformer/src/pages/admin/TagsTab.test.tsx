import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import TagsTab from './tabs/TagsTab'
import { AdminDataContext, type AdminData } from './useAdminData'
import type { AdminDataset } from './types'

afterEach(cleanup)

const facets = [
  { key: 'cell_type', label: 'Cell type', order: 2, columns: ['cell_type'] },
  { key: 'tissue', label: 'Tissue', order: 1, columns: ['tissue'] },
]

function ds(obs_columns: unknown[] | null): AdminDataset {
  return {
    slug: 'alpha',
    name: 'Alpha',
    metadata: obs_columns == null ? null : { obs_columns },
  } as unknown as AdminDataset
}

function renderTab(dataset: AdminDataset) {
  const value = { status: 'ready', datasets: [dataset], collections: [], datasources: [], facets } as AdminData
  render(
    <MemoryRouter>
      <AdminDataContext.Provider value={value}>
        <TagsTab dataset={dataset} />
      </AdminDataContext.Provider>
    </MemoryRouter>,
  )
}

describe('TagsTab', () => {
  it('orders mapped columns by facet order, then unmapped', () => {
    renderTab(ds([
      { name: 'n_counts', dtype: 'numeric', cardinality: null, values: null },
      { name: 'cell_type', dtype: 'categorical', cardinality: 2, values: ['a', 'b'] },
      { name: 'tissue', dtype: 'categorical', cardinality: 1, values: ['lung'] },
    ]))
    const text = document.body.textContent ?? ''
    const t = text.indexOf('Tissue')
    const c = text.indexOf('Cell type')
    const n = text.indexOf('not used')
    expect(t).toBeGreaterThan(-1)
    expect(t).toBeLessThan(c)
    expect(c).toBeLessThan(n)
  })

  it('shows 20 chips and a show-all toggle for long value lists', () => {
    const values = Array.from({ length: 30 }, (_, i) => `v${i}`)
    renderTab(ds([{ name: 'cell_type', dtype: 'categorical', cardinality: 30, values }]))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(20)
    fireEvent.click(screen.getByText('show all (30)'))
    expect(screen.getAllByText(/^v\d+$/)).toHaveLength(30)
  })

  it('says when metadata is missing', () => {
    renderTab(ds(null))
    expect(screen.getByText('Not harvested yet')).toBeTruthy()
  })
})
