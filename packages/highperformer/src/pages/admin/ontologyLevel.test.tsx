import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { levelMeaning, levelTag } from './ontologyLevel'

afterEach(cleanup)

const tagOf = (level: string) => {
  const { container } = render(levelTag(level))
  return container.querySelector('.ant-tag') as HTMLElement
}

describe('levelMeaning', () => {
  it('Ontology mapped asks for current terms, as the backend does', () => {
    expect(levelMeaning('harmonised')).toBe('Every value of those five fields is confirmed against an ontology, using current (not deprecated) terms.')
  })
})

describe('levelTag', () => {
  it('gives each rung its own colour', () => {
    expect(tagOf('not_explorable').className).toContain('ant-tag-red')
    expect(tagOf('described').className).toContain('ant-tag-gold')
    expect(tagOf('harmonised').className).toContain('ant-tag-green')
    const explorable = tagOf('explorable')
    expect(explorable.className).not.toContain('ant-tag-gold')
    expect(explorable.textContent).toBe('Opens in viewer')
    expect(tagOf('not_explorable').textContent).toBe("Can't open")
  })
})
