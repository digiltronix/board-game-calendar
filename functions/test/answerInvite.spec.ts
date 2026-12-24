import { beforeEach, describe, expect, it, vi } from 'vitest'
import { get, ref } from '~/helpers/screenshot/firebase-database'
import { answerInvite } from '../src/index'

vi.mock('firebase-admin/database', () => import('./adminDatabase'))

const invitee = { email: 'Dee@example.com', email_verified: true }

beforeEach(() => {
  window.__SCREENSHOT_FIXTURE = {
    gatherings: {
      planned: {
        state: 'pending',
        host: 'sam',
        emailInvites: { e1: 'dee@example.com' },
      },
      canceled: {
        state: 'canceled',
        host: 'sam',
        emailInvites: { e1: 'dee@example.com' },
      },
      full: {
        state: 'confirmed',
        host: 'sam',
        maxGuests: 2,
        guests: { ann: 'accepted', ben: 'accepted', cat: 'invited' },
        emailInvites: { e1: 'dee@example.com' },
      },
      own: {
        state: 'pending',
        host: 'dee',
        emailInvites: { e1: 'dee@example.com' },
      },
    },
  }
})

const answer = (
  gatheringId: string,
  response: string,
  { uid = 'dee', token = invitee }: { uid?: string; token?: object } = {}
) =>
  answerInvite.run({
    auth: { uid, token },
    data: { gatheringId, response },
  } as never)

const guestsOf = async (gatheringId: string) =>
  (await get(ref(null, `gatherings/${gatheringId}/guests`))).val()

describe('answerInvite', () => {
  it('turns the invite into a guest', async () => {
    await answer('planned', 'accepted')

    const gathering = await get(ref(null, 'gatherings/planned'))
    expect(gathering.val()).toEqual({
      state: 'pending',
      host: 'sam',
      guests: { dee: 'accepted' },
      emailInvites: {},
    })
  })

  it.each([
    ['an unverified address', { ...invitee, email_verified: false }],
    ['no address', {}],
  ])('refuses an account with %s as such', async (_, token) => {
    await expect(
      answer('planned', 'accepted', { token })
    ).rejects.toMatchObject({
      code: 'permission-denied',
    })
  })

  it.each([
    ['canceled', 'This gathering has been canceled.'],
    ['own', "You're hosting this gathering."],
    ['full', 'This gathering is full.'],
  ])('says why nobody can join the %s gathering', async (id, message) => {
    await expect(answer(id, 'accepted')).rejects.toMatchObject({
      code: 'failed-precondition',
      message,
    })
  })

  it('gives a place to the next guest only once somebody drops out', async () => {
    const cat = { uid: 'cat', token: {} } // guests need no email address
    await expect(answer('full', 'accepted', cat)).rejects.toThrow('full')
    await answer('full', 'declined', { uid: 'ben', token: {} })
    await answer('full', 'accepted', cat)

    expect(await guestsOf('full')).toEqual({
      ann: 'accepted',
      ben: 'declined',
      cat: 'accepted',
    })
  })

  it('takes a decline, and a repeated accept, when it is full', async () => {
    await answer('full', 'accepted', { uid: 'ann' })
    await answer('full', 'declined')

    expect(await guestsOf('full')).toMatchObject({
      ann: 'accepted',
      dee: 'declined',
    })
  })
})
