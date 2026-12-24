import { ref, watch, type Ref } from 'vue'
import {
  ref as dbRef,
  get,
  query,
  orderByChild,
  startAt,
  endAt,
  limitToFirst,
} from 'firebase/database'
import constants from '~/helpers/constants'
import { digitsOf, nationalPhone } from '~/helpers/profile'
import type { Friend, Person } from '~/helpers/types'

// Debounced friend search over the public profiles/ node's queryable*
// indexes, annotating each result with friendship status.
export function useFriendSearch(
  friends: Ref<Friend[]>,
  onError: (err: unknown) => void
) {
  const userStore = useUserStore()
  const db = useNuxtApp().$db

  // clearable text fields set the model to null
  const searchQuery = ref<string | null>('')
  const searchResults = ref<Record<string, Person>>({})
  const isSearching = ref(false)
  const nothingFound = computed(
    () =>
      !isSearching.value &&
      isSearchable(searchQuery.value) &&
      !Object.keys(searchResults.value).length
  )
  let searchTimerId: number | undefined
  // Answers can arrive out of order; only the latest search's counts
  let latestSearch = 0

  function isSearchable(input: string | null): input is string {
    return (input?.trim().length ?? 0) >= constants.MinSearchLength
  }

  watch(searchQuery, (input) => {
    clearTimeout(searchTimerId)
    const thisSearch = ++latestSearch
    isSearching.value = isSearchable(input)
    if (!isSearchable(input)) {
      searchResults.value = {}
      return
    }
    searchTimerId = window.setTimeout(
      () => search(input.trim(), () => thisSearch === latestSearch),
      constants.DebounceThrottleInMs
    )
  })

  async function profilesStarting(field: string, term: string) {
    const snapshot = await get(
      query(
        dbRef(db, 'profiles'),
        orderByChild(field),
        startAt(term),
        endAt(term + '\uf8ff'),
        limitToFirst(10)
      )
    )
    return snapshot.val() as Record<string, Person> | null
  }

  async function findProfiles(input: string) {
    if (input.includes('@'))
      return profilesStarting('queryableEmail', input.toLowerCase())
    if (
      /^[\d\s\-().+]+$/.test(input) &&
      digitsOf(input).length >= constants.MinPhoneSearchDigits
    )
      return profilesStarting(
        'queryablePhone',
        digitsOf(nationalPhone(input) ?? input)
      )
    const [byName, byLastName] = await Promise.all([
      profilesStarting('queryableName', input.toLowerCase()),
      profilesStarting('queryableLastName', input.toLowerCase()),
    ])
    return { ...byName, ...byLastName }
  }

  async function search(input: string, isLatest: () => boolean) {
    try {
      const ownUid = userStore.user!.uid
      const { [ownUid]: _own, ...filtered } = (await findProfiles(input)) ?? {}
      await Promise.all(
        Object.entries(filtered).map(async ([id, person]) => {
          person.isFriend = friends.value.some((friend) => friend.userId === id)
          // the rules let a sender read their own outgoing request entry
          const sentSnap = await get(
            dbRef(db, `friendRequests/${id}/${ownUid}`)
          )
          person.requestSent = sentSnap.exists()
        })
      )
      if (isLatest()) searchResults.value = filtered
    } catch (err) {
      if (isLatest()) onError(err)
    } finally {
      if (isLatest()) isSearching.value = false
    }
  }

  return { searchQuery, searchResults, isSearching, nothingFound }
}
