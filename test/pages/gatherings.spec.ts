import { describe, expect, it } from 'vitest'
import type { Gathering } from '~/helpers/types'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

const hosted = {
  state: 'pending',
  datetime: '2099-05-01T23:00:00.000Z',
  timezone: 'America/New_York',
  initiator: ME,
  host: ME,
  maxGuests: 0,
  location: '42 Dice Ave',
}

describe('gatherings', () => {
  it('lists a hosted gathering and confirms it', async () => {
    const app = await openApp('/calendar', {
      data: {
        userGatherings: { [ME]: { g1: true } },
        gatherings: { g1: hosted },
      },
    })
    await eventually(() => expect(app.text()).toContain('42 Dice Ave'))

    buttonNamed('Confirm').click()

    await eventually(() => expect(app.text()).toContain('confirmed'))
    expect(savedAt('gatherings/g1/state')).toBe('confirmed')
  })

  it('cancels only after the host confirms it', async () => {
    await openApp('/calendar', {
      data: {
        userGatherings: { [ME]: { g1: true } },
        gatherings: {
          g1: {
            ...hosted,
            guests: { ann: 'accepted', ben: 'declined' },
            emailInvites: { i1: 'sam@example.com' },
          },
        },
      },
    })
    await eventually(() => buttonNamed('Cancel').click())
    await eventually(() =>
      expect(document.body.textContent).toContain('2 people will get')
    )
    buttonNamed('Keep gathering').click()
    expect(savedAt('gatherings/g1/state')).toBe('pending')

    await eventually(() => buttonNamed('Cancel').click())
    await eventually(() => buttonNamed('Cancel gathering').click())

    await eventually(() =>
      expect(savedAt('gatherings/g1/state')).toBe('canceled')
    )
  })

  it('shows the host who was invited by email', async () => {
    const app = await openApp('/calendar', {
      data: {
        userGatherings: { [ME]: { g1: true } },
        gatherings: {
          g1: { ...hosted, emailInvites: { i1: 'sam@example.com' } },
        },
      },
    })

    await eventually(() => expect(app.text()).toContain('sam@example.com'))
    expect(app.text()).not.toContain('No guests')
  })

  it('lists an invite that was sent to my email address', async () => {
    const app = await openApp('/calendar', {
      callables: {
        listMyEmailInvites: () => ({
          invites: [
            {
              gatheringId: 'g1',
              host: 'Sam Taylor',
              datetime: hosted.datetime,
              games: ['Scythe'],
            },
          ],
        }),
      },
    })

    await eventually(() => expect(app.text()).toContain('Pending invites'))
    expect(app.text()).toContain('Sam Taylor')
  })

  it('creates a gathering and shows it on the calendar', async () => {
    const app = await openApp('/gatherings/new')
    await eventually(() => app.get('input[type="date"]'))

    await app.get('input[type="date"]').setValue('2099-05-01')
    await app.get('input[type="time"]').setValue('19:00')
    await app.get('input[type="email"]').setValue('sam@example.com')
    await app.get('form').trigger('submit')

    await eventually(() => expect(app.text()).toContain('Hosting'))
    const [created] = Object.values(
      savedAt('gatherings') as Record<string, Gathering>
    )
    expect(created).toMatchObject({ host: ME, state: 'pending' })
    expect(Object.values(created?.emailInvites ?? {})).toEqual([
      'sam@example.com',
    ])
  })
})
