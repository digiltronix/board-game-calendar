import { defineStore } from 'pinia'
import { type User, signOut as firebaseSignOut } from 'firebase/auth'

export const useUserStore = defineStore('user', {
  state: () => ({
    user: null as User | null,
  }),
  actions: {
    setUser(user: User | null) {
      this.user = user
    },
    async signOut() {
      const { $auth } = useNuxtApp()
      await firebaseSignOut($auth)
      this.user = null
    },
  },
})
