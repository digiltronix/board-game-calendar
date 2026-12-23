import {
  get,
  ref,
  remove,
  set,
  update,
} from '~/helpers/screenshot/firebase-database'

// The app's in-memory database, behind the admin SDK's method-style API.
// Mock 'firebase-admin/database' with this module.
export const getDatabase = () => ({
  ref: (path = '') => {
    const node = ref(null, path)
    return {
      get: () => get(node),
      set: (value: unknown) => set(node, value),
      remove: () => remove(node),
      update: (values: Record<string, unknown>) => update(node, values),
      async transaction(change: (current: unknown) => unknown) {
        const next = change((await get(node)).val())
        if (next === undefined) return { committed: false }
        await set(node, next)
        return { committed: true }
      },
    }
  },
})
