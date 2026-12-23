import { getDatabase, ref, update } from 'firebase/database'
import { expect, it } from 'vitest'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

it('keeps the answers that arrive while the host is editing', async () => {
  const app = await openApp('/gatherings/new?id=g1', {
    data: {
      profiles: {
        ann: { name: 'Ann' },
        ben: { name: 'Ben' },
        cat: { name: 'Cat' },
      },
      users: { [ME]: { friends: { ann: true, ben: true, cat: true } } },
      userGatherings: { [ME]: { g1: true }, ben: { g1: true } },
      gatherings: {
        g1: {
          state: 'pending',
          datetime: '2099-05-01T23:00:00.000Z',
          timezone: 'America/New_York',
          initiator: ME,
          host: ME,
          maxGuests: 0,
          guests: { ann: 'invited', ben: 'invited' },
          emailInvites: { e1: 'dee@example.com' },
        },
      },
    },
  })
  await eventually(() => expect(app.text()).toContain('Ann'))

  // Ann accepts, and Dee joins from an email invite
  await update(ref(getDatabase(), 'gatherings/g1'), {
    'guests/ann': 'accepted',
    'guests/dee': 'accepted',
    'emailInvites/e1': null,
  })

  // The host swaps Ben for Cat
  const friends = app
    .findAll('.v-select')
    .find((field) => field.text().includes('Invite friends'))!
  await friends.get('.v-field').trigger('mousedown')
  const option = (name: string) =>
    [...document.querySelectorAll<HTMLElement>('.v-list-item')].find(
      (item) => item.textContent?.trim() === name
    )!
  await eventually(() => expect(option('Cat')).toBeTruthy())
  option('Ben').click()
  await eventually(() => expect(friends.text()).not.toContain('Ben'))
  option('Cat').click()
  await eventually(() => expect(friends.text()).toContain('Cat'))
  buttonNamed('Save changes').click()

  await eventually(() => expect(app.text()).toContain('Hosting'))
  expect(savedAt('gatherings/g1/guests')).toEqual({
    ann: 'accepted',
    cat: 'invited',
    dee: 'accepted',
  })
  expect(savedAt('userGatherings/cat/g1')).toBe(true)
  expect(savedAt('userGatherings/ben/g1')).toBeUndefined()
})

it('asks guests who accepted to answer again when the date moves', async () => {
  const app = await openApp('/gatherings/new?id=g1', {
    data: {
      gatherings: {
        g1: {
          state: 'pending',
          datetime: '2099-05-01T23:00:00.000Z',
          timezone: 'America/New_York',
          initiator: ME,
          host: ME,
          maxGuests: 0,
          guests: { ann: 'accepted', ben: 'declined' },
        },
      },
    },
  })
  await eventually(() => app.get('input[type="date"]'))
  expect(app.text()).not.toContain('will be asked again')

  // Dee joins from an email invite while the form is open
  await update(ref(getDatabase(), 'gatherings/g1/guests'), { dee: 'accepted' })
  await app.get('input[type="date"]').setValue('2099-05-08')
  expect(app.text()).toContain('will be asked again')
  buttonNamed('Save changes').click()

  await eventually(() =>
    expect(savedAt('gatherings/g1/guests')).toEqual({
      ann: 'invited',
      ben: 'declined',
      dee: 'invited',
    })
  )
})
