import { describe, expect, it } from 'vitest'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

const game = (id: string, name: string) => ({ id, name, thumbnail: '' })

describe('moving between pages that differ only in their query', () => {
  it('opens an empty form for a new gathering after editing one', async () => {
    const original = {
      state: 'pending',
      datetime: '2099-05-01T23:00:00.000Z',
      timezone: 'America/New_York',
      initiator: ME,
      host: ME,
      maxGuests: 0,
      location: '42 Dice Ave',
    }
    const app = await openApp('/gatherings/new?id=g1', {
      data: {
        userGatherings: { [ME]: { g1: true } },
        gatherings: { g1: { ...original } },
      },
    })
    await eventually(() => expect(app.text()).toContain('Save changes'))

    buttonNamed('New gathering').click()

    await eventually(() => expect(app.text()).toContain('Create gathering'))
    await app.get('input[type="date"]').setValue('2099-06-01')
    await app.get('input[type="time"]').setValue('19:00')
    await app.get('form').trigger('submit')
    await eventually(() =>
      expect(Object.keys(savedAt('gatherings') as object)).toHaveLength(2)
    )
    expect(savedAt('gatherings/g1')).toEqual(original)
  })

  it("returns from a friend's collection to your own", async () => {
    const app = await openApp('/gamecollection?uid=sam', {
      data: {
        profiles: { sam: { name: 'Sam' } },
        users: {
          sam: { collection: { a: game('1', 'Scythe') } },
          [ME]: { collection: { b: game('2', 'Wingspan') } },
        },
      },
    })
    await eventually(() => expect(app.text()).toContain('Scythe'))

    buttonNamed('Game collection').click()

    await eventually(() => expect(app.get('h1').text()).toBe('Game collection'))
    await eventually(() => expect(app.text()).toContain('Wingspan'))
    expect(app.text()).not.toContain('Scythe')
  })
})
