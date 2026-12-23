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
  it('reaches the other guests when one account no longer exists', async () => {
    await onGatheringStateChange.run({
      params: { gatheringId: 'g1' },
      data: {
        before: { val: () => 'confirmed' },
        after: { val: () => 'canceled' },
      },
    } as never)

    expect(recipients()).toEqual(['ann@example.com', 'ben@example.com'])
  })
})
