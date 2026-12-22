import { mountSuspended } from '@nuxt/test-utils/runtime'
import { vi } from 'vitest'
import { RouterLink } from 'vue-router'
import { getAuth } from 'firebase/auth'
import App from '~/app.vue'

// The account that the in-memory firebase/auth signs in
export const ME = 'screenshot-uid-1'

type World = {
  data?: Record<string, unknown> // database contents
  callables?: Window['__SCREENSHOT_CALLABLES'] // Cloud Functions by name
  signedIn?: boolean
}

// Opens the whole app at `route`
export async function openApp(
  route: string,
  { data = {}, callables = {}, signedIn = true }: World = {}
) {
  window.__SCREENSHOT_FIXTURE = data
  window.__SCREENSHOT_CALLABLES = callables
  useUserStore().setUser(signedIn ? getAuth().currentUser : null)
  return mountSuspended(App, {
    route,
    attachTo: document.body,
    // mountSuspended leaves it out, and Vuetify's `to` prop then does nothing
    global: { components: { RouterLink } },
  })
}

// Retries until the page has caught up; generous because CI machines are slow
export function eventually(assertion: () => unknown) {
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
