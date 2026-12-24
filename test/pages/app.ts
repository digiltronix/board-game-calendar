import { mountSuspended } from '@nuxt/test-utils/runtime'
import { onTestFinished, vi } from 'vitest'
import { RouterLink } from 'vue-router'
import { getAuth } from 'firebase/auth'
import { getDatabase, ref, update } from 'firebase/database'
import App from '~/app.vue'

// The account that the in-memory firebase/auth signs in
export const ME = 'screenshot-uid-1'

export const refusal = (code: string, message = '') =>
  Object.assign(new Error(message), { code: `functions/${code}` })

// What the answerInvite Cloud Function does for a guest or an email invitee
async function answerInvite({
  gatheringId,
  response,
}: Record<'gatheringId' | 'response', string>) {
  const { guests = {}, emailInvites = {} } = (savedAt(
    `gatherings/${gatheringId}`
  ) ?? {}) as Record<string, Record<string, string> | undefined>
  const invite = Object.entries(emailInvites).find(
    ([, email]) => email === getAuth().currentUser?.email
  )
  if (!guests[ME] && !invite) throw refusal('not-found')
  await update(ref(getDatabase()), {
    [`gatherings/${gatheringId}/guests/${ME}`]: response,
    [`userGatherings/${ME}/${gatheringId}`]: true,
    ...(invite && {
      [`gatherings/${gatheringId}/emailInvites/${invite[0]}`]: null,
    }),
  })
}

type World = {
  data?: Record<string, unknown> // database contents
  callables?: Window['__SCREENSHOT_CALLABLES'] // other Cloud Functions by name
  signedIn?: boolean
  latency?: number // ms before a database read answers
}

// Opens the whole app at `route`
export async function openApp(
  route: string,
  { data = {}, callables = {}, signedIn = true, latency }: World = {}
) {
  window.__SCREENSHOT_FIXTURE = structuredClone(data) // the app writes to it
  window.__SCREENSHOT_CALLABLES = { answerInvite, ...callables }
  window.__SCREENSHOT_LATENCY_MS = latency
  useUserStore().setUser(signedIn ? getAuth().currentUser : null)
  const app = await mountSuspended(App, {
    route,
    attachTo: document.body,
    // mountSuspended leaves it out, and Vuetify's `to` prop then does nothing
    global: { components: { RouterLink } },
  })
  onTestFinished(() => app.unmount())
  return app
}

// Retries until the page has caught up; generous because CI machines are slow
export function eventually<T>(assertion: () => T | Promise<T>) {
  return vi.waitFor(assertion, { timeout: 10_000 })
}

export function savedAt(path: string): unknown {
  return path
    .split('/')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      window.__SCREENSHOT_FIXTURE
    )
}

export function buttonNamed(name: string): HTMLElement {
  const button = [...document.querySelectorAll<HTMLElement>('button, a')].find(
    (element) => element.textContent?.trim() === name
  )
  if (!button) throw new Error(`No button named "${name}"`)
  return button
}

// Everything the page has shown since the call
export function watchPage() {
  const seen: string[] = []
  const observer = new MutationObserver(() =>
    seen.push(document.body.textContent ?? '')
  )
  observer.observe(document.body, { childList: true, subtree: true })
  onTestFinished(() => observer.disconnect())
  return () => seen.join('\n')
}
