import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CollectionsRedirect, SettingsRedirect, TagsRedirect } from './AdminRoutes'

function Where() {
  const { pathname, search } = useLocation()
  return <div data-testid="where">{pathname + search}</div>
}

function renderAt(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/tags" element={<TagsRedirect />} />
        <Route path="/admin/settings" element={<SettingsRedirect />} />
        <Route path="/admin/collections" element={<CollectionsRedirect />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('old admin links', () => {
  afterEach(cleanup)

  it('sends the Tags page to Fields, keeping its tab', () => {
    renderAt('/admin/tags?tab=columns')
    expect(screen.getByTestId('where').textContent).toBe('/admin/fields?tab=columns')
  })

  it('sends Settings to Fields, where the homepage filters are', () => {
    renderAt('/admin/settings')
    expect(screen.getByTestId('where').textContent).toBe('/admin/fields')
  })

  it('sends the old Collections page to Datasets', () => {
    renderAt('/admin/collections')
    expect(screen.getByTestId('where').textContent).toBe('/admin')
  })
})
