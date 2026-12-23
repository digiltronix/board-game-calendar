import { ref } from 'vue'
import { ref as dbRef, get } from 'firebase/database'
import type { GatheringWithId } from '~/helpers/gatherings'
import type { Gathering, GuestResponse } from '~/helpers/types'

// Display-name resolution for gatherings: guests of hosted gatherings and
// hosts of invitations. Names are cached for the lifetime of the composable.
export function useGatheringDisplay() {
  const db = useNuxtApp().$db
  const names = ref<Record<string, string>>({})

  async function resolveNames(sections: {
    hosting: GatheringWithId[]
    invited: GatheringWithId[]
    past?: GatheringWithId[]
  }) {
    const wanted = new Set<string>()
    for (const gathering of sections.hosting)
      Object.keys(gathering.guests ?? {}).forEach((guestUid) => wanted.add(guestUid))
    for (const gathering of sections.invited) wanted.add(gathering.host)
    for (const gathering of sections.past ?? []) wanted.add(gathering.host)
    const missing = [...wanted].filter((personUid) => !(personUid in names.value))
    await Promise.all(
      missing.map(async (personUid) => {
        try {
          const snap = await get(dbRef(db, `profiles/${personUid}/name`))
          names.value[personUid] = snap.val() ?? 'Unknown player'
        } catch {
          names.value[personUid] = 'Unknown player'
        }
      })
    )
  }

  // Everyone invited, as the host sees them. People invited by email go by
  // their address, and become guests when they answer.
  function guestEntries(
    gathering: Gathering
  ): { id: string; name: string; response: GuestResponse }[] {
    const guests = Object.entries(gathering.guests ?? {})
    const emailInvites = Object.entries(gathering.emailInvites ?? {})
    return [
      ...guests.map(([id, response]) => ({
        id,
        name: names.value[id] ?? '…',
        response,
      })),
      ...emailInvites.map(([id, email]) => ({
        id,
        name: email,
        response: 'invited' as const,
      })),
    ]
  }

  return { names, resolveNames, guestEntries }
}
