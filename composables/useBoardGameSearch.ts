import { ref, computed } from 'vue'
import type { Ref } from 'vue'
import { httpsCallable } from 'firebase/functions'
import { useNuxtApp } from 'nuxt/app'
import helpers from '~/helpers/helpers'
import type {
  BoardGameSearchResult,
  DisplayableItemType,
} from '~/helpers/types'
import constants from '~/helpers/constants'

interface BggThingResult {
  id: string
  name: string
  description: string
  image: string
  thumbnail: string
  yearpublished: string | null
  minplayers: string | null
  maxplayers: string | null
  minplaytime: string | null
  maxplaytime: string | null
  minage: string | null
  categories: string[] | null
}

export function useBoardGameSearch(
  idsInCollection: Ref<string[]>,
  onError: (error: Error) => void
) {
  const { $functions } = useNuxtApp()
  const { searchInput, searchResults, selectedItem, isLoading, resetSearch } =
    useBggSearch(onError)
  const queriedEntries = ref<DisplayableItemType[]>([])

  const entriesToShow = computed(() =>
    queriedEntries.value.map((entry) => ({
      ...entry,
      incollection: idsInCollection.value.includes(entry.id),
    }))
  )

  function resetData() {
    resetSearch()
    queriedEntries.value = []
  }

  function _getEntriesToShow(): BoardGameSearchResult[] {
    return selectedItem.value
      ? [selectedItem.value]
      : searchResults.value.slice(0, constants.NumberToShow)
  }

  async function displayEntries() {
    const entries = _getEntriesToShow()
    if (!entries.length) {
      queriedEntries.value = []
      return
    }
    try {
      const bggThingFn = httpsCallable<
        { ids: string[] },
        { items: BggThingResult[] }
      >($functions, 'bggThing')
      const result = await bggThingFn({ ids: entries.map((e) => e.id) })
      queriedEntries.value = (result.data.items ?? [])
        .filter((item): item is BggThingResult => !!item)
        .map((item) => {
          const thumb = item.thumbnail ?? ''
          const thumbnailUrl = thumb.startsWith('//') ? `https:${thumb}` : thumb
          return {
            id: item.id,
            name: item.name,
            description: helpers.decodeHtml(item.description),
            image: item.image,
            thumbnail: thumbnailUrl,
            url: `https://boardgamegeek.com/boardgame/${item.id}`,
            maxplayers: item.maxplayers ?? '',
            maxplaytime: item.maxplaytime ?? '',
            minage: item.minage ?? '',
            minplayers: item.minplayers ?? '',
            minplaytime: item.minplaytime ?? '',
            yearpublished: item.yearpublished ?? '',
            categories: item.categories ?? [],
            incollection: false,
          }
        })
    } catch (err) {
      onError(helpers.handleError(err))
    }
  }

  return {
    searchResults,
    selectedItem,
    searchInput,
    isLoading,
    entriesToShow,
    resetData,
    displayEntries,
  }
}
