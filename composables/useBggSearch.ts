import { ref, watch } from 'vue'
import { httpsCallable } from 'firebase/functions'
import helpers from '~/helpers/helpers'
import type { BoardGameSearchResult } from '~/helpers/types'
import constants from '~/helpers/constants'

interface BggSearchItem {
  id: string
  name: string
  yearpublished: string | null
}

// Score a result by how closely its name matches the search query.
// Lower score = better match.
function relevanceScore(name: string, query: string): number {
  const n = name.toLowerCase()
  const q = query.toLowerCase()
  if (n === q) return 0 // exact match
  if (n.startsWith(q + ' ') || n.startsWith(q + ':')) return 1 // query is the full first word
  if (n.startsWith(q)) return 2 // prefix match
  if (n.includes(q)) return 3 // substring match
  return 4 // BGG matched it some other way (alternate name, etc.)
}

function toSearchResults(
  items: BggSearchItem[],
  query: string
): BoardGameSearchResult[] {
  return items
    .map((item) => ({
      id: item.id,
      name: item.name,
      displayname:
        item.name + (item.yearpublished ? ` (${item.yearpublished})` : ''),
      yearpublished: item.yearpublished ?? '0',
    }))
    .sort(
      (a, b) =>
        relevanceScore(a.name, query) - relevanceScore(b.name, query) ||
        // Within the same relevance tier: shorter name first (less noise),
        // then more recent year as tiebreaker
        a.name.length - b.name.length ||
        +b.yearpublished - +a.yearpublished
    )
}

// Searches BoardGameGeek as the user types, for a v-autocomplete
export function useBggSearch(onError: (error: Error) => void) {
  const { $functions } = useNuxtApp()
  const bggSearch = httpsCallable<
    { query: string; type: string },
    { items: BggSearchItem[] }
  >($functions, 'bggSearch')

  const searchInput = ref('')
  const searchResults = ref<BoardGameSearchResult[]>([])
  const selectedItem = ref<BoardGameSearchResult | null>(null)
  const isLoading = ref(false)
  let timerId: number | undefined
  // Answers can arrive out of order; only the latest search's counts
  let latestSearch = 0

  async function search(query: string) {
    const thisSearch = ++latestSearch
    const isLatest = () => thisSearch === latestSearch
    isLoading.value = true
    try {
      const { data } = await bggSearch({
        query,
        type: constants.BggBoardGameType,
      })
      if (isLatest())
        searchResults.value = toSearchResults(data.items ?? [], query)
    } catch (err) {
      if (isLatest()) onError(helpers.handleError(err))
    } finally {
      if (isLatest()) isLoading.value = false
    }
  }

  watch(searchInput, (input) => {
    // v-autocomplete empties its input when the user leaves it, which must not
    // call off the search for what they typed
    if (selectedItem.value || !input) return
    clearTimeout(timerId)
    const query = input.trim()
    if (query.length < constants.MinGameSearchLength) return
    timerId = window.setTimeout(
      () => search(query),
      constants.DebounceThrottleInMs
    )
  })

  function resetSearch() {
    clearTimeout(timerId)
    latestSearch++
    isLoading.value = false
    selectedItem.value = null
    searchResults.value = []
    searchInput.value = ''
  }

  return { searchInput, searchResults, selectedItem, isLoading, resetSearch }
}
