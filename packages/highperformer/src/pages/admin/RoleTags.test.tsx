import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import RoleTags, { RoleLegend } from './RoleTags'

afterEach(cleanup)

describe('RoleTags', () => {
  it('shows each role once, marked with where it comes from', () => {
    render(<RoleTags providerRoles={['lab', 'admin']} appRoles={['admin', 'curator']} />)
    expect(screen.getAllByRole('listitem').map((el) => el.getAttribute('aria-label'))).toEqual([
      'admin: provider role and app role',
      'curator: app role',
      'lab: provider role',
    ])
    expect(screen.getByLabelText('admin: provider role and app role').querySelectorAll('[data-source]')).toHaveLength(2)
    expect(screen.getByLabelText('lab: provider role').querySelector('[data-source="provider"]')).not.toBeNull()
    expect(screen.getByLabelText('curator: app role').querySelector('[data-source="app"]')).not.toBeNull()
  })

  it('colours roles that have an app grant', () => {
    render(<RoleTags providerRoles={['lab', 'admin']} appRoles={['admin']} />)
    expect(screen.getByLabelText('admin: provider role and app role').className).toContain('ant-tag-blue')
    expect(screen.getByLabelText('lab: provider role').className).not.toContain('ant-tag-blue')
  })

  it('renders nothing for no roles', () => {
    const { container } = render(<RoleTags providerRoles={[]} appRoles={[]} />)
    expect(container.querySelectorAll('.ant-tag')).toHaveLength(0)
  })
})

describe('RoleLegend', () => {
  it('names both marks', () => {
    render(<RoleLegend />)
    expect(screen.getByText('Provider role')).toBeTruthy()
    expect(screen.getByText('App role')).toBeTruthy()
  })
})
