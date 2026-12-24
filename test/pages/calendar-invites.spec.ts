import { describe, expect, it } from 'vitest'
import {
  ME,
  buttonNamed,
  eventually,
  openApp,
  refusal,
  savedAt,
  watchPage,
} from './app'

const LINK = '/calendar?id=g1&respond=accepted'
const EMPTY = 'No gatherings yet'
// Of the account that the in-memory firebase/auth signs in
const MY_EMAIL = 'player@example.com'

const invitation = {
  state: 'pending',
  datetime: '2099-05-01T23:00:00.000Z',
  timezone: 'America/New_York',
  initiator: 'sam',
  host: 'sam',
  maxGuests: 0,
  location: '42 Dice Ave',
}

const asGuest = (response: string) => ({
  userGatherings: { [ME]: { g1: true } },
  gatherings: { g1: { ...invitation, guests: { [ME]: response } } },
})

const invitedByEmail = (email: string) => ({
  gatherings: { g1: { ...invitation, emailInvites: { i1: email } } },
})

describe('answering from an invite email', () => {
  it.each(['invited', 'accepted'])(
    'saves the answer of a guest whose response is "%s" without an error',
    async (response) => {
      const seen = watchPage()
      await openApp(LINK, { data: asGuest(response) })

      await eventually(() => expect(seen()).toContain('You accepted the inv'))
      expect(savedAt(`gatherings/g1/guests/${ME}`)).toBe('accepted')
      await eventually(() => expect(useRoute().fullPath).toBe('/calendar'))
    }
  )

  it('turns an email invite into a gathering without looking empty', async () => {
    const seen = watchPage()
    const app = await openApp(LINK, {
      data: invitedByEmail(MY_EMAIL),
    })

    await eventually(() => expect(app.text()).toContain('42 Dice Ave'))
    expect(app.text()).toContain('You accepted')
    expect(seen()).toContain('Accepting the invite')
    expect(seen()).not.toContain(EMPTY)
  })

  it('offers to switch when the invite is for another account', async () => {
    const app = await openApp(LINK, {
      data: invitedByEmail('someone.else@example.com'),
    })
    await eventually(() =>
      expect(app.text()).toContain(`find this invite for ${MY_EMAIL}`)
    )

    buttonNamed('Switch account').click()

    await eventually(() => expect(useRoute().path).toBe('/signin'))
    expect(useRoute().query.redirect).toBe(LINK)
  })

  it('says when the account has no verified email address', async () => {
    const app = await openApp(LINK, {
      data: invitedByEmail(MY_EMAIL),
      callables: {
        answerInvite: () => {
          throw refusal('permission-denied')
        },
      },
    })

    await eventually(() => {
      expect(app.text()).toContain('no verified email address')
      expect(buttonNamed('Switch account')).toBeTruthy()
    })
    expect(document.body.textContent).not.toContain('canceled')
  })

  it('passes on why else the answer was refused', async () => {
    const reason = 'This gathering is full.'
    await openApp(LINK, {
      data: invitedByEmail(MY_EMAIL),
      callables: {
        answerInvite: () => {
          throw refusal('failed-precondition', reason)
        },
      },
    })

    await eventually(() => expect(document.body.textContent).toContain(reason))
  })
})

describe('a gathering with a maximum', () => {
  const openCalendar = (guests: Record<string, string>) =>
    openApp('/calendar', {
      data: {
        ...asGuest('invited'),
        gatherings: { g1: { ...invitation, maxGuests: 1, guests } },
      },
    })

  it('lets a guest accept while there is a place', async () => {
    const app = await openCalendar({ ann: 'invited', [ME]: 'invited' })
    await eventually(() => expect(app.text()).toContain('42 Dice Ave'))
    buttonNamed('Accept').click()

    await eventually(() => expect(app.text()).toContain('You accepted'))
    expect(savedAt(`gatherings/g1/guests/${ME}`)).toBe('accepted')
  })

  it('lets a guest only decline once it is full', async () => {
    const app = await openCalendar({ ann: 'accepted', [ME]: 'invited' })

    await eventually(() => expect(app.text()).toContain('Full'))
    expect(buttonNamed('Accept')).toHaveProperty('disabled', true)
    buttonNamed('Decline').click()

    await eventually(() => expect(app.text()).toContain('You declined'))
  })
})

describe('calendar loading', () => {
  it('never looks empty while gatherings are on their way', async () => {
    const seen = watchPage()
    const app = await openApp('/calendar', { data: asGuest('invited') })

    await eventually(() => expect(app.text()).toContain('42 Dice Ave'))
    expect(seen()).not.toContain(EMPTY)
  })

  it('says so once there is nothing to show', async () => {
    const app = await openApp('/calendar')

    await eventually(() => expect(app.text()).toContain(EMPTY))
  })
})
