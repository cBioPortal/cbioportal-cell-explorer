import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SchemaWord, { SCHEMA_DOC_URL } from './SchemaWord'

describe('SchemaWord', () => {
  afterEach(cleanup)

  it('says the schema doc is coming until it is published', async () => {
    expect(SCHEMA_DOC_URL).toBeNull()
    const { container } = render(<p>The fields of the Cell Explorer <SchemaWord />.</p>)
    expect(container.textContent).toBe('The fields of the Cell Explorer schema.')
    expect(screen.queryByRole('link')).toBeNull()
    const word = screen.getByText('schema')
    expect(word.style.textDecorationStyle).toBe('dotted')
    fireEvent.mouseEnter(word)
    expect(await screen.findByText('Schema documentation coming soon')).toBeTruthy()
  })

  it('links to the schema doc once it has a URL', () => {
    render(<SchemaWord href="https://example.org/schema" />)
    const link = screen.getByRole('link', { name: 'schema' })
    expect(link.getAttribute('href')).toBe('https://example.org/schema')
    expect(link.getAttribute('target')).toBe('_blank')
  })
})
