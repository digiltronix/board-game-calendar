import type { Database } from 'firebase/database'
import type { Auth } from 'firebase/auth'
import type { Functions } from 'firebase/functions'
import type { LogLevel } from '~/helpers/helpers'

declare module 'nuxt/app' {
  interface NuxtApp {
    $auth: Auth
    $db: Database
    $functions: Functions
    $logEvent: (eventName: string, params?: Record<string, unknown>) => void
    $log: (
      logLevel: LogLevel,
      message: string,
      details?: Record<string, string>
    ) => void
    $setAnalyticsUserId: (uid: string | null) => void
  }
}

export {}
