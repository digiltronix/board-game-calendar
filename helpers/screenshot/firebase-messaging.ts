// Mock for firebase/messaging — used when NUXT_PUBLIC_SCREENSHOT_MODE=true.

export function getMessaging(): null {
  return null
}
export async function getToken(): Promise<string> {
  return 'screenshot-mock-fcm-token'
}
type Message = { messageId: string; data: Record<string, string> }
let onForegroundMessage: ((message: Message) => void) | undefined

export function onMessage(
  _messaging: unknown,
  handler: (message: Message) => void
): () => void {
  onForegroundMessage = handler
  return () => {}
}
// Page tests call it to have Firebase deliver a push to the open page
export function deliverMessage(message: Message) {
  onForegroundMessage?.(message)
}
export async function isSupported(): Promise<boolean> {
  return false
}
