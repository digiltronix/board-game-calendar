import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onGatheringMoved, onGatheringStateChange } from '../src/index'

vi.mock('firebase-admin/database', () => import('./adminDatabase'))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    async getUser(uid: string) {
      if (uid === 'gone') throw new Error('auth/user-not-found')
      return { email: `${uid}@example.com` }
    },
  }),
}))

const { sendEachForMulticast } = vi.hoisted(() => ({
  sendEachForMulticast: vi.fn(async (_message: object) => ({ responses: [] })),
}))
vi.mock('firebase-admin/messaging', () => ({
  getMessaging: () => ({ sendEachForMulticast }),
}))

type Email = { to: string; subject: string; html: string }
let emails: Email[]

const gathering = {
  state: 'confirmed',
  datetime: '2099-05-01T23:00:00.000Z',
  timezone: 'America/New_York',
  host: 'sam',
  location: '1 Main St',
  guests: {
    ann: 'accepted',
    ben: 'invited',
    cat: 'declined',
    gone: 'accepted',
  },
  emailInvites: { e1: 'dee@example.com' },
}

beforeEach(() => {
  emails = []
  vi.stubEnv('RESEND_API_KEY', 'test-key')
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    emails.push(JSON.parse(init.body))
    return new Response('{}')
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  window.__SCREENSHOT_FIXTURE = {
    profiles: { sam: { name: 'Sam' } },
    gatherings: { g1: gathering },
  }
})

const recipients = () => emails.map((email) => email.to).sort()

async function edit(changes: object) {
  const event = {
    params: { gatheringId: 'g1' },
    data: {
      before: { val: () => gathering },
      after: { val: () => ({ ...gathering, ...changes }) },
    },
  }
  await onGatheringMoved.run(event as never)
}

describe('moving a gathering', () => {
  it('asks everyone who had not declined about a new date', async () => {
    await edit({
      datetime: '2099-05-08T23:00:00.000Z',
      guests: {
        ann: 'invited',
        ben: 'invited',
        cat: 'declined',
        gone: 'invited',
        newcomer: 'invited', // gets an invite instead
      },
    })

    expect(recipients()).toEqual([
      'ann@example.com',
      'ben@example.com',
      'dee@example.com',
    ])
    expect(emails[0]?.subject).toContain('May 8, 2099')
    expect(emails[0]?.html).toContain('May 1, 2099')
    expect(emails[0]?.html).toContain('respond=accepted')
  })

  it('tells the same people about a new place, without asking again', async () => {
    await edit({ location: '2 Elm St' })

    expect(recipients()).toEqual([
      'ann@example.com',
      'ben@example.com',
      'dee@example.com',
    ])
    expect(emails[0]?.html).toContain('2 Elm St')
    expect(emails[0]?.html).not.toContain('respond=')
  })

  it.each([
    ['answers and notes', { guests: { ann: 'declined' }, notes: 'Bring dice' }],
    ['canceled gatherings', { state: 'canceled', location: '2 Elm St' }],
  ])('stays quiet about %s', async (_what, changes) => {
    await edit(changes)

    expect(emails).toEqual([])
  })
})

describe('canceling a gathering', () => {
  const setState = (from: string, to: string) =>
    onGatheringStateChange.run({
      params: { gatheringId: 'g1' },
      data: { before: { val: () => from }, after: { val: () => to } },
    } as never)

  // What onGatheringEmailInvite records when it sends an invite
  const recordInviteTo = (email: string) => {
    const key = createHash('sha256').update(email).digest('hex')
    Object.assign(window.__SCREENSHOT_FIXTURE!, {
      emailInviteIndex: { [key]: { g1: true } },
    })
  }

  it('reaches the other guests when one account no longer exists', async () => {
    await setState('confirmed', 'canceled')

    expect(recipients()).toEqual(['ann@example.com', 'ben@example.com'])
  })

  it('leaves showing the push to the service worker', async () => {
    Object.assign(window.__SCREENSHOT_FIXTURE!, {
      users: { ann: { fcmTokens: { phone: 1 } } },
    })

    await setState('confirmed', 'canceled')

    // Firebase would show a `notification` payload too, so twice in all
    expect(sendEachForMulticast.mock.calls).toEqual([
      [
        {
          tokens: ['phone'],
          data: {
            title: expect.stringContaining('canceled'),
            body: 'Hosted by Sam',
            link: expect.stringContaining('/calendar'),
          },
        },
      ],
    ])
  })

  it('tells people who have not answered an email invite, once', async () => {
    recordInviteTo('dee@example.com')

    await setState('confirmed', 'canceled')
    await setState('confirmed', 'canceled')

    expect(recipients().filter((to) => to === 'dee@example.com')).toHaveLength(
      1
    )
  })

  it('does not confirm to people who have not answered', async () => {
    recordInviteTo('dee@example.com')

    await setState('pending', 'confirmed')

    expect(recipients()).toEqual(['ann@example.com'])
  })
})
