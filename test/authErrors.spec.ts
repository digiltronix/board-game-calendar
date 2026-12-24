import { describe, it, expect } from 'vitest'
import { authErrorMessage } from '~/helpers/authErrors'

describe('authErrorMessage', () => {
  it('maps known auth error codes to friendly messages', () => {
    expect(
      authErrorMessage({ code: 'auth/invalid-credential' }, 'google.com')
    ).toBe('Sign-in failed. Please try again.')
    expect(
      authErrorMessage({ code: 'auth/popup-blocked' }, 'google.com')
    ).toContain('popup')
  })

  it.each([
    ['facebook.com', 'Continue with Google'],
    ['google.com', 'Continue with Facebook'],
  ])('sends an account that %s cannot open to "%s"', (provider, button) => {
    const error = { code: 'auth/account-exists-with-different-credential' }
    expect(authErrorMessage(error, provider)).toContain(button)
  })

  it('falls back to a generic message for unknown codes', () => {
    expect(authErrorMessage({ code: 'auth/some-new-code' }, 'google.com')).toBe(
      'Something went wrong. Please try again.'
    )
  })

  it('handles non-error inputs without throwing', () => {
    expect(authErrorMessage(null, 'google.com')).toBe(
      'Something went wrong. Please try again.'
    )
    expect(authErrorMessage('boom', 'google.com')).toBe(
      'Something went wrong. Please try again.'
    )
    expect(authErrorMessage(undefined, 'google.com')).toBe(
      'Something went wrong. Please try again.'
    )
  })
})
