import { getAuth } from 'firebase/auth'
import { describe, expect, it, vi } from 'vitest'
import { deliverMessage } from '~/helpers/screenshot/firebase-messaging'
import { ME, buttonNamed, eventually, openApp, savedAt } from './app'

const ENABLE = 'Enable notifications'
const devices = () => Object.keys(savedAt(`users/${ME}/fcmTokens`) ?? {})

describe('notifications', () => {
  it('can be turned on again after turning them off', async () => {
    const app = await openApp('/profile')

    for (let round = 0; round < 2; round++) {
      await eventually(() => buttonNamed(ENABLE).click())
      await eventually(() => expect(app.text()).toContain('Notifications on'))
      expect(devices()).toHaveLength(1)

      buttonNamed('Turn off').click()
      await eventually(() => buttonNamed(ENABLE))
      expect(devices()).toEqual([])
    }
  })

  it('shows a push that arrives while the app is open', async () => {
    const app = await openApp('/profile')
    await eventually(() => buttonNamed(ENABLE).click())
    await eventually(() => expect(app.text()).toContain('Notifications on'))

    const data = {
      title: 'Game night',
      body: 'Hosted by Sam',
      link: '/calendar',
    }
    deliverMessage({ messageId: 'm1', data })

    const { showNotification } = await navigator.serviceWorker.register('')
    await vi.waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith(
        'Game night',
        expect.objectContaining({
          body: 'Hosted by Sam',
          data: { link: '/calendar' },
        })
      )
    )
  })
})

// Last, because it reloads the modules that the open app uses
describe('notifications allowed on an earlier visit', () => {
  it.each([
    ['this device', 'screenshot-mock-fcm-token', true],
    ['only another device', 'laptop-token', false],
  ])('start from whether %s is registered', async (_, token, isOn) => {
    window.__SCREENSHOT_FIXTURE = {
      users: { [ME]: { fcmTokens: { [token]: 1 } } },
    }
    useUserStore().setUser(getAuth().currentUser)
    vi.stubGlobal('Notification', { permission: 'granted' })
    vi.resetModules() // the permission is read once
    const fresh = await import('~/composables/useNotifications')

    const { enabled, canEnable } = fresh.useNotifications()

    await vi.waitFor(() => expect(canEnable.value).toBe(!isOn))
    await vi.waitFor(() => expect(enabled.value).toBe(isOn))
  })
})
