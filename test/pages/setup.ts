import { vi } from 'vitest'

// Browser APIs that Vuetify and the layout need and jsdom lacks. jsdom has no
// layout, so observers have nothing to report and no media query matches.
class IdleObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', IdleObserver)
vi.stubGlobal('IntersectionObserver', IdleObserver)
vi.stubGlobal('visualViewport', new EventTarget())
vi.stubGlobal('matchMedia', (media: string) =>
  Object.assign(new EventTarget(), { media, matches: false })
)
