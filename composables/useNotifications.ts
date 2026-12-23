import { ref, computed } from 'vue'
import { ref as dbRef, get, set, remove } from 'firebase/database'
import { getApp } from 'firebase/app'

export type NotificationPermissionState =
  'default' | 'granted' | 'denied' | 'unsupported'

// What sendPushToUser in functions/src/index.ts puts in a message
type PushData = { title: string; body: string; link: string }

const supported =
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator

// Module-scoped, like the state below, so every component sees the same.
const permission = ref<NotificationPermissionState>(
  supported
    ? (Notification.permission as NotificationPermissionState)
    : 'unsupported'
)

// Whether this device is registered for the account's pushes; null until
// checked. Distinct from `permission`, which only the browser's own settings
// can revoke: it stays 'granted' after the user hits "Turn off" here.
const registered = ref<boolean | null>(null)
// The uid that `registered` is about, so that switching accounts without a
// reload checks again instead of showing the previous account's status.
let checkedUid: string | undefined

// Attached at most once per page load, however many components call
// useNotifications().
let foregroundListenerAttached = false

// The service worker's onBackgroundMessage only fires while no tab is visible;
// otherwise Firebase delivers here. Shown through the service worker, because
// `new Notification()` throws on Android; its notificationclick handler opens
// the link.
async function attachForegroundListener() {
  if (foregroundListenerAttached) return
  foregroundListenerAttached = true
  const { getMessaging, onMessage } = await import('firebase/messaging')
  onMessage(getMessaging(getApp()), async ({ data, messageId }) => {
    const { title, body, link } = data as PushData
    const registration = await useServiceWorker().register()
    await registration?.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { link },
      tag: messageId, // every visible tab gets the message; show it once
    })
  })
}

// Where this device's registration for the account's pushes is stored. Keyed by
// the FCM token itself (RTDB keys forbid only '.', '#', '$', '[', ']', '/', none
// of which appear in one), so re-enabling overwrites the entry.
async function deviceTokenPath(uid: string, vapidKey: string): Promise<string> {
  const registration = await useServiceWorker().register()
  if (!registration) throw new Error('Notifications are not available')
  const { getMessaging, getToken } = await import('firebase/messaging')
  const token = await getToken(getMessaging(getApp()), {
    vapidKey,
    serviceWorkerRegistration: registration,
  })
  return `users/${uid}/fcmTokens/${token}`
}

export function useNotifications() {
  const db = useNuxtApp().$db
  const userStore = useUserStore()
  const vapidKey = useRuntimeConfig().public.fcmVapidKey as string
  const enabling = ref(false)

  const enabled = computed(
    () => permission.value === 'granted' && registered.value === true
  )
  const canEnable = computed(
    () =>
      permission.value === 'default' ||
      (permission.value === 'granted' && registered.value === false)
  )

  async function checkRegistration(uid: string) {
    let found = false
    try {
      const path = await deviceTokenPath(uid, vapidKey)
      found = (await get(dbRef(db, path))).exists()
    } catch (err) {
      console.error('Could not check the notification status', err)
    }
    if (checkedUid === uid) registered.value = found
  }

  const uid = userStore.user?.uid
  if (checkedUid !== uid) {
    checkedUid = uid
    registered.value = false
    if (uid && permission.value === 'granted') {
      // Granted on an earlier visit; neither call prompts the user again.
      registered.value = null
      void attachForegroundListener()
      void checkRegistration(uid)
    }
  }

  // Resolves to false when the user doesn't grant permission
  async function enable(): Promise<boolean> {
    enabling.value = true
    try {
      permission.value = await Notification.requestPermission()
      if (permission.value !== 'granted') return false
      const path = await deviceTokenPath(userStore.user!.uid, vapidKey)
      await set(dbRef(db, path), Date.now())
      registered.value = true
      await attachForegroundListener()
      return true
    } finally {
      enabling.value = false
    }
  }

  // Stops this device from receiving the account's pushes
  async function disable(): Promise<void> {
    await remove(
      dbRef(db, await deviceTokenPath(userStore.user!.uid, vapidKey))
    )
    registered.value = false
  }

  return {
    permission,
    enabled,
    canEnable,
    enabling,
    supported,
    enable,
    disable,
  }
}
