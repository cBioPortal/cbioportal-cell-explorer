import { describe, expect, it } from 'vitest'
import { slugify } from './slugify'

describe('slugify', () => {
  it('lowercases and joins words with single dashes', () => {
    expect(slugify('HTAPP 982 — scRNA-seq')).toBe('htapp-982-scrna-seq')
  })

  it('trims leading and trailing separators', () => {
    expect(slugify('  Lung (v2)  ')).toBe('lung-v2')
  })
})
