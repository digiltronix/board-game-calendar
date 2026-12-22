// firebase/functions stand-in, aliased in when NUXT_PUBLIC_SCREENSHOT_MODE=true.
// Callables return empty results unless the page test puts a handler under the
// function's name in window.__SCREENSHOT_CALLABLES.

type Handler = (data: never) => unknown

declare global {
  interface Window {
    __SCREENSHOT_CALLABLES?: Record<string, Handler>
  }
}

export function getFunctions(
  _app?: unknown,
  _region?: string
): Record<string, never> {
  return {}
}

export function httpsCallable(_functions: unknown, name: string) {
  return async (data?: unknown) => {
    const handler = window.__SCREENSHOT_CALLABLES?.[name]
    return { data: handler ? await handler(data as never) : { items: [] } }
  }
}

export function connectFunctionsEmulator(): void {}
