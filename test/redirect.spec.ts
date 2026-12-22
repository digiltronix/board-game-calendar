import { describe, expect, it } from 'vitest'
import { redirectTarget } from '~/helpers/redirect'

describe('redirectTarget', () => {
  it('returns to a page within the app', () => {
    const link = '/calendar?id=g1&respond=accepted'
    expect(redirectTarget(link)).toBe(link)
  })

  it.each([undefined, 'https://example.com', '//example.com', ['/a', '/b']])(
    'falls back to the collection for %j',
    (redirect) => {
      expect(redirectTarget(redirect)).toBe('/gamecollection')
    }
  )
})
