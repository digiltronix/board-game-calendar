import { describe, it, expect } from 'vitest'
import { nextEmailInviteRateLimitState } from '../functions/src/emailInviteRateLimit'

const WINDOW_MS = 60 * 60 * 1000
const MAX = 20
const T0 = 1_800_000_000_000

const next = (
  current: Parameters<typeof nextEmailInviteRateLimitState>[0],
  now = T0
) => nextEmailInviteRateLimitState(current, now, WINDOW_MS, MAX)

describe('nextEmailInviteRateLimitState', () => {
  it('starts a fresh window at count 1 when there is no prior state', () => {
    expect(next(null)).toEqual({ windowStart: T0, count: 1 })
  })

  it('starts a fresh window when the previous one has elapsed', () => {
    const expired = { windowStart: T0 - WINDOW_MS - 1, count: MAX }
    expect(next(expired, T0)).toEqual({ windowStart: T0, count: 1 })
  })

  it('increments within an active window, preserving windowStart', () => {
    const current = { windowStart: T0, count: 5 }
    expect(next(current, T0 + 1000)).toEqual({ windowStart: T0, count: 6 })
  })

  it('allows the request that brings count up to the max', () => {
    const current = { windowStart: T0, count: MAX - 1 }
    expect(next(current, T0)).toEqual({ windowStart: T0, count: MAX })
  })

  it('denies further requests until the whole window has elapsed', () => {
    const current = { windowStart: T0, count: MAX }
    expect(next(current, T0)).toBeUndefined()
    expect(next(current, T0 + WINDOW_MS)).toBeUndefined()
  })
})
