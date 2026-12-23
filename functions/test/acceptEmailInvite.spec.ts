import { beforeEach, describe, expect, it, vi } from 'vitest'
import { get, ref } from '~/helpers/screenshot/firebase-database'
import { acceptEmailInvite } from '../src/index'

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
      own: {
        state: 'pending',
        host: 'dee',
        emailInvites: { e1: 'dee@example.com' },
      },
    },
  }
})

const accept = (gatheringId: string, token: object = invitee) =>
  acceptEmailInvite.run({
    auth: { uid: 'dee', token },
    data: { gatheringId, response: 'accepted' },
  } as never)

describe('acceptEmailInvite', () => {
  it('turns the invite into a guest', async () => {
    await accept('planned')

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
    await expect(accept('planned', token)).rejects.toMatchObject({
      code: 'permission-denied',
    })
  })

  it.each([
    ['canceled', 'This gathering has been canceled.'],
    ['own', "You're hosting this gathering."],
  ])('says why nobody can join the %s gathering', async (id, message) => {
    await expect(accept(id)).rejects.toMatchObject({
      code: 'failed-precondition',
      message,
    })
  })
})
