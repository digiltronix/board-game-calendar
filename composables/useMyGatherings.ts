import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ref as dbRef, onValue, remove } from 'firebase/database'
import type { GatheringWithId } from '~/helpers/gatherings'
import type { Gathering } from '~/helpers/types'

// Live list of the gatherings the user hosts or is a guest of. Gatherings are
// readable only by their participants, so this follows the user's own
// userGatherings/{uid} index and listens to each entry.
export function useMyGatherings(uid: string, onError: (err: unknown) => void) {
  const db = useNuxtApp().$db

  const gatheringsById = ref<Record<string, Gathering>>({})
  const indexLoaded = ref(false)
  // Listed in the index, but not yet read or refused
  const unansweredIds = ref(new Set<string>())
  // Until this clears, a missing gathering may simply not have arrived yet
  const loading = computed(
    () => !indexLoaded.value || unansweredIds.value.size > 0
  )
  const gatherings = computed<GatheringWithId[]>(() =>
    Object.entries(gatheringsById.value).map(([id, gathering]) => ({
      id,
      ...gathering,
    }))
  )

  let unsubscribeIndex: (() => void) | null = null
  const gatheringListeners = new Map<string, () => void>()

  function drop(id: string) {
    const { [id]: _gone, ...rest } = gatheringsById.value
    gatheringsById.value = rest
  }

  function follow(id: string) {
    unansweredIds.value.add(id)
    const unsubscribe = onValue(
      dbRef(db, `gatherings/${id}`),
      (snapshot) => {
        const val = snapshot.val() as Gathering | null
        if (val) gatheringsById.value = { ...gatheringsById.value, [id]: val }
        else drop(id)
        unansweredIds.value.delete(id)
      },
      () => {
        // unreadable: deleted or uninvited with the pointer left behind —
        // drop it and clean up our own dangling index entry
        unfollow(id)
        void remove(dbRef(db, `userGatherings/${uid}/${id}`)).catch(() => {})
      }
    )
    gatheringListeners.set(id, unsubscribe)
  }

  function unfollow(id: string) {
    gatheringListeners.get(id)?.()
    gatheringListeners.delete(id)
    unansweredIds.value.delete(id)
    drop(id)
  }

  onMounted(() => {
    unsubscribeIndex = onValue(
      dbRef(db, `userGatherings/${uid}`),
      (snapshot) => {
        const ids = new Set(Object.keys(snapshot.val() ?? {}))
        for (const id of ids) if (!gatheringListeners.has(id)) follow(id)
        for (const id of [...gatheringListeners.keys()])
          if (!ids.has(id)) unfollow(id)
        indexLoaded.value = true
      },
      (err) => {
        indexLoaded.value = true
        onError(err)
      }
    )
  })

  onUnmounted(() => {
    unsubscribeIndex?.()
    for (const unsubscribe of gatheringListeners.values()) unsubscribe()
    gatheringListeners.clear()
  })

  return { gatherings, loading }
}
