import { describe, expect, it } from 'vitest'
import { formatCell } from './valueFormat'

describe('formatCell', () => {
  it('shows missing as a muted null', () => expect(formatCell(null)).toEqual({ text: 'null', muted: true }))
  it('shows NaN and infinities plainly', () => {
    expect(formatCell(NaN)).toEqual({ text: 'NaN' })
    expect(formatCell(Infinity)).toEqual({ text: 'Inf' })
    expect(formatCell(-Infinity)).toEqual({ text: '-Inf' })
  })
  it('keeps 64-bit integers exact', () => expect(formatCell(9007199254740993n)).toEqual({ text: '9007199254740993' }))
  it('shows integers in full', () => expect(formatCell(1842)).toEqual({ text: '1842' }))
  it('abbreviates floats with the stored value on hover', () =>
    expect(formatCell(0.123456789012)).toEqual({ text: '0.123457', title: '0.123456789012' }))
  it('gives no hover when nothing was abbreviated', () => expect(formatCell(0.5)).toEqual({ text: '0.5' }))
  it('shows booleans as words', () => {
    expect(formatCell(true)).toEqual({ text: 'true' })
    expect(formatCell(false)).toEqual({ text: 'false' })
  })
  it('shows strings as they are, empty included', () => {
    expect(formatCell('CD8 T')).toEqual({ text: 'CD8 T' })
    expect(formatCell('')).toEqual({ text: '' })
  })
  it('shows a code with no category', () =>
    expect(formatCell({ outOfRange: 57 })).toEqual({ text: 'code 57 (no category)', muted: true }))
})
