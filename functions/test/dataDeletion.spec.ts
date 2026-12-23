import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { get, ref, set, update } from '~/helpers/screenshot/firebase-database'
import { facebookDataDeletion } from '../src/index'

const { getUserByProviderUid, deleteUser } = vi.hoisted(() => ({
  getUserByProviderUid: vi.fn(),
  deleteUser: vi.fn(),
}))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    getUserByProviderUid,
    getUser: async () => ({ email: 'jo@example.com' }),
    deleteUser,
  }),
}))
// The app's in-memory database, behind the admin SDK's method-style API
vi.mock('firebase-admin/database', () => ({
  getDatabase: () => ({
    ref: (path = '') => ({
      get: () => get(ref(null, path)),
      set: (value: unknown) => set(ref(null, path), value),
      update: (values: Record<string, unknown>) =>
        update(ref(null, path), values),
    }),
  }),
}))

const SECRET = 'test-secret'

async function requestDeletion(secret = SECRET) {
  const payload = Buffer.from(JSON.stringify({ user_id: 'fb1' })).toString(
    'base64url'
  )
  const signature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url')
  const res = {
    statusCode: 0,
    body: {} as { url?: string; confirmation_code?: string },
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(body: object) {
      this.body = body
    },
  }
  await facebookDataDeletion(
    {
      method: 'POST',
      body: { signed_request: `${signature}.${payload}` },
    } as never,
    res as never
  )
  const { confirmation_code: code } = res.body
  const recorded = await get(ref(null, `dataDeletionRequests/${code}`))
  return { ...res, recorded: recorded.val() }
}

describe('facebookDataDeletion', () => {
  beforeEach(() => {
    vi.stubEnv('FACEBOOK_APP_SECRET', SECRET)
    getUserByProviderUid.mockResolvedValue({ uid: 'jo' })
    deleteUser.mockResolvedValue(undefined)
    window.__SCREENSHOT_FIXTURE = {
      profiles: { jo: { name: 'Jo' }, sam: { name: 'Sam' } },
      users: {
        jo: { friends: { sam: true }, address: '1 Main St' },
        sam: { friends: { jo: true, ann: true } },
      },
    }
  })

  it('erases the account and records that it did', async () => {
    const { statusCode, body, recorded } = await requestDeletion()

    expect(statusCode).toBe(200)
    expect(body.url).toContain(`code=${body.confirmation_code}`)
    expect(recorded).toEqual({ completedAt: expect.any(Number) })
    expect(deleteUser).toHaveBeenCalledWith('jo')
    expect(window.__SCREENSHOT_FIXTURE).toMatchObject({
      profiles: { sam: { name: 'Sam' } },
      users: { sam: { friends: { ann: true } } },
    })
    expect(JSON.stringify(window.__SCREENSHOT_FIXTURE)).not.toContain('jo')
  })

  it('records a failure when the account could not be deleted', async () => {
    deleteUser.mockRejectedValue(new Error('unavailable'))

    const { statusCode, recorded } = await requestDeletion()

    expect(statusCode).toBe(200)
    expect(recorded).toEqual({ failedAt: expect.any(Number) })
  })

  it('counts an unknown account as done, since there is nothing to erase', async () => {
    getUserByProviderUid.mockRejectedValue({ code: 'auth/user-not-found' })

    const { recorded } = await requestDeletion()

    expect(recorded).toEqual({ completedAt: expect.any(Number) })
  })

  it('refuses a request that Facebook did not sign', async () => {
    const { statusCode, recorded } = await requestDeletion('forged')

    expect(statusCode).toBe(400)
    expect(recorded).toBeNull()
  })
})
