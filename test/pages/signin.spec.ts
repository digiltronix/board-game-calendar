import { describe, expect, it } from 'vitest'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

const INVITE_LINK = '/calendar?id=g1&respond=accepted'

const data = () => ({
  userGatherings: { [ME]: { g1: true } },
  gatherings: {
    g1: {
      state: 'pending',
      datetime: '2099-05-01T23:00:00.000Z',
      timezone: 'America/New_York',
      initiator: 'sam',
      host: 'sam',
      maxGuests: 0,
      guests: { [ME]: 'invited' },
    },
  },
})

const myAnswer = () => savedAt(`gatherings/g1/guests/${ME}`)

describe('signing in', () => {
  it('carries an invite from the email through to a saved answer', async () => {
    const app = await openApp(INVITE_LINK, { data: data(), signedIn: false })
    await eventually(() => expect(app.text()).toContain("You're invited"))
    expect(myAnswer()).toBe('invited')

    buttonNamed('Continue with Google').click()

    await eventually(() => expect(myAnswer()).toBe('accepted'))
    expect(useRoute().path).toBe('/calendar')
  })

  it('still answers the invite when already signed in', async () => {
    const redirect = encodeURIComponent(INVITE_LINK)
    await openApp(`/signin?redirect=${redirect}`, { data: data() })

    await eventually(() => expect(myAnswer()).toBe('accepted'))
  })

  it.each([
    [
      'takes the name of a new user from the account',
      undefined,
      { name: 'Alex Johnson', queryableLastName: 'johnson' },
    ],
    [
      'keeps the name that the user chose, and makes its last name searchable',
      'Lex Luna',
      { name: 'Lex Luna', queryableLastName: 'luna' },
    ],
  ])('%s', async (_, name, expected) => {
    const profile = name && { name, queryableName: name.toLowerCase() }
    const app = await openApp('/signin', {
      signedIn: false,
      data: { profiles: { [ME]: profile } },
    })
    await eventually(() => expect(app.text()).toContain('Welcome back'))

    buttonNamed('Continue with Google').click()

    await eventually(() => expect(useRoute().path).toBe('/gamecollection'))
    expect(savedAt(`profiles/${ME}`)).toMatchObject({
      ...expected,
      queryableName: expected.name.toLowerCase(),
    })
  })

  it('mentions no invite to other visitors, and opens the collection', async () => {
    const app = await openApp('/signin', { signedIn: false })
    await eventually(() => expect(app.text()).toContain('Welcome back'))

    buttonNamed('Continue with Google').click()

    await eventually(() => expect(useRoute().path).toBe('/gamecollection'))
  })
})
