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
    id: slug, slug, name: slug.toUpperCase(), bindings: [],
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
})
