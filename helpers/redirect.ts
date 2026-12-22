import routes from './routes'

// Where to go once signed in: the page that sent the user to
// /signin?redirect=…, or their collection. Only paths within the app count;
// anything else would be an open redirect.
export function redirectTarget(redirect: unknown): string {
  return typeof redirect === 'string' && /^\/(?!\/)/.test(redirect)
    ? redirect
    : routes.gameCollection
}
