import { describe, expect, it } from 'vitest'
import { eventually, openApp } from './app'

describe('signing in', () => {
  it('keeps where a signed-out visitor was going', async () => {
    const link = '/calendar?id=g1&respond=accepted'
    const app = await openApp(link, { signedIn: false })

    await eventually(() => expect(app.text()).toContain('Continue with Google'))
    expect(useRoute().query.redirect).toBe(link)
  })
})
