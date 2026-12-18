import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ReadinessDots from './ReadinessDots'

describe('ReadinessDots', () => {
  it('three dots in section order with a spoken summary', () => {
    render(<ReadinessDots statuses={{ explore: 'ready', metadata: 'linked', chat: 'off' }} />)
    const dots = screen.getByRole('img', { name: 'Explore: Ready, Metadata: Core fields linked, Chat: Off' })
    expect([...dots.querySelectorAll('[data-dot]')].map((d) => d.getAttribute('data-dot'))).toEqual(['green', 'gold', 'grey'])
  })
})
