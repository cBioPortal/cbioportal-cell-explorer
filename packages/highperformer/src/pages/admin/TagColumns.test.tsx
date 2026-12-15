import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { mappingHref } from './MappingGrid'
import TagColumns from './TagColumns'
import type { AdminDataset, AdminField } from './types'

vi.mock('./bindingsApi', () => ({ listUnboundColumns: vi.fn(async () => []), setBinding: vi.fn() }))

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const tissue = { key: 'tissue', label: 'Tissue', kind: 'schema', canonical: 'tissue', suggested: ['tissue_type'], description: null, filter: { order: 1, enabled: true } } as AdminField
const ds = (slug: string) =>
  ({
    id: slug, slug, name: slug.toUpperCase(),
    // As the server sends it: an auto binding that found no column.
    bindings: [{ field: 'tissue', state: 'auto', column: null, constant: null, values: null, problem: null }],
    metadata: { status: 'ok', fetched_at: '2026-12-01T00:00:00Z', obs_columns: [{ name: 'tissue_type', dtype: 'categorical', values: ['lung'] }] },
  }) as unknown as AdminDataset

describe('TagColumns suggested columns', () => {
  it('Use for N datasets links to Mapping in apply mode', async () => {
    render(
      <MemoryRouter>
        <TagColumns datasets={[ds('a'), ds('b')]} fields={[tissue]} />
      </MemoryRouter>,
    )
    const link = await screen.findByRole('link', { name: 'Use for 2 datasets' })
    expect(link.getAttribute('href')).toBe(mappingHref({ field: 'tissue', column: 'tissue_type', datasets: ['a', 'b'] }))
  })

  it('only counts datasets where the field has no working source', async () => {
    const fed = {
      ...ds('a'),
      bindings: [{ field: 'tissue', state: 'auto', column: 'tissue', constant: null, values: ['lung'], problem: null }],
      metadata: {
        status: 'ok', fetched_at: '2026-12-01T00:00:00Z',
        obs_columns: [
          { name: 'tissue', dtype: 'categorical', values: ['lung'] },
          { name: 'tissue_type', dtype: 'categorical', values: ['lung'] },
        ],
      },
    } as unknown as AdminDataset
    render(
      <MemoryRouter>
        <TagColumns datasets={[fed, ds('b')]} fields={[tissue]} />
      </MemoryRouter>,
    )
    const link = await screen.findByRole('link', { name: 'Use for 1 dataset' })
    expect(link.getAttribute('href')).toBe(mappingHref({ field: 'tissue', column: 'tissue_type', datasets: ['b'] }))
  })

  it('offers no Use link when every dataset already has a source', async () => {
    const fed = (slug: string) =>
      ({
        ...ds(slug),
        bindings: [{ field: 'tissue', state: 'constant', column: null, constant: 'lung', values: ['lung'], problem: null }],
      }) as unknown as AdminDataset
    render(
      <MemoryRouter>
        <TagColumns datasets={[fed('a'), fed('b')]} fields={[tissue]} />
      </MemoryRouter>,
    )
    await screen.findByText('tissue_type')
    expect(screen.queryByRole('link', { name: /^Use for/ })).toBeNull()
  })
})

