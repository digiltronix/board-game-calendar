import { expect, it } from 'vitest'
import { ME, eventually, openApp, watchPage } from './app'

it('never says there are no games while the collection is on its way', async () => {
  const seen = watchPage()
  const app = await openApp('/gamecollection', {
    data: {
      users: { [ME]: { collection: { c1: { id: '1', name: 'Wingspan' } } } },
    },
    latency: 2500,
  })

  await eventually(() => expect(app.text()).toContain('Showing 1 of 1'))
  expect(seen()).not.toContain('No games yet')
})

it('never says there are no friends while their profiles are on their way', async () => {
  const seen = watchPage()
  const app = await openApp('/friends', {
    data: {
      users: { [ME]: { friends: { ann: true } } },
      profiles: { ann: { name: 'Ann' } },
    },
  })

  await eventually(() => expect(app.text()).toContain('Ann'))
  expect(seen()).not.toContain('No friends yet')
})
