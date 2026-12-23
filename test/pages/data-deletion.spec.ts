import { expect, it } from 'vitest'
import { eventually, openApp } from './app'

it.each([
  [{ completedAt: 1 }, 'request is complete'],
  [{ failedAt: 1 }, "couldn't finish your data deletion request"],
  [null, "couldn't find the result"],
])(
  'tells a signed-out visitor how the request went: %j',
  async (result, text) => {
    const app = await openApp('/data-deletion?code=abcdef0123456789', {
      data: { dataDeletionRequests: { abcdef0123456789: result } },
      signedIn: false,
    })

    await eventually(() => expect(app.text()).toContain(text))
  }
)
