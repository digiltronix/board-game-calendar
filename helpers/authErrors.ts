const messages: Record<string, string> = {
  'auth/invalid-credential': 'Sign-in failed. Please try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests':
    'Too many attempts. Please wait a few minutes and try again.',
  'auth/popup-closed-by-user': 'Sign-in was canceled.',
  'auth/cancelled-popup-request': 'Sign-in was canceled.',
  'auth/popup-blocked':
    'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
  'auth/network-request-failed':
    'Network error. Check your connection and try again.',
}

// The sign-in page has two buttons, so an account that one of them can't open
// belongs to the other
const otherButton: Record<string, string> = {
  'google.com': 'Continue with Facebook',
  'facebook.com': 'Continue with Google',
}

export function authErrorMessage(error: unknown, providerId: string): string {
  const code = (error as { code?: string } | null)?.code
  if (code === 'auth/account-exists-with-different-credential')
    return `You already have an account with this email. Use "${otherButton[providerId]}" to sign in to it.`
  if (code && messages[code]) return messages[code]
  return 'Something went wrong. Please try again.'
}
