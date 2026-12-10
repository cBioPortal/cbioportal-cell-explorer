import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppShell, { selectedKey, type AppShellItem } from './AppShell'

const ITEMS: AppShellItem[] = [
  { key: 'datasets', label: 'Datasets', to: '/admin' },
  { key: 'tags', label: 'Tags', to: '/admin/tags' },
]

let phone = false
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  phone = false
  localStorage.clear()
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width: 720px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.matchMedia = originalMatchMedia
})

function renderShell(path = '/admin') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell label="Admin" items={ITEMS}>
        <p>page body</p>
      </AppShell>
    </MemoryRouter>,
  )
}

describe('selectedKey', () => {
  it('picks the longest matching route', () => {
    expect(selectedKey('/admin', ITEMS)).toBe('datasets')
    expect(selectedKey('/admin/tags', ITEMS)).toBe('tags')
    expect(selectedKey('/admin/datasets/alpha', ITEMS)).toBe('datasets')
  })

  it('does not match a route that only shares a prefix', () => {
    expect(selectedKey('/administer', ITEMS)).toBeUndefined()
    expect(selectedKey('/other', ITEMS)).toBeUndefined()
  })
})

describe('AppShell', () => {
  it('renders the section label, nav links, back link and page body', () => {
    renderShell()
    expect(screen.getByText('Admin')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Datasets/ }).getAttribute('href')).toBe('/admin')
    expect(screen.getByRole('link', { name: /Tags/ }).getAttribute('href')).toBe('/admin/tags')
    expect(screen.getByRole('link', { name: /Back to Cell Explorer/ }).getAttribute('href')).toBe('/')
    expect(screen.getByText('page body')).toBeTruthy()
  })

  it('collapses and remembers it', () => {
    renderShell()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.queryByText('Admin')).toBeNull()
    expect(localStorage.getItem('cce.appShell.collapsed')).toBe('1')

    cleanup()
    renderShell()
    expect(screen.queryByText('Admin')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(screen.getByText('Admin')).toBeTruthy()
    expect(localStorage.getItem('cce.appShell.collapsed')).toBe('0')
  })

  it('renders open when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    renderShell()
    expect(screen.getByText('Admin')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.queryByText('Admin')).toBeNull()
  })

  it('uses a top bar and drawer at phone width', () => {
    phone = true
    renderShell()
    expect(screen.queryByText('Admin')).toBeNull()
    expect(screen.getByText('page body')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(screen.getByText('Admin')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Tags/ })).toBeTruthy()
  })
})
