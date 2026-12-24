<template>
  <v-row justify="center">
    <v-col cols="12" sm="11" md="9" lg="6">
      <v-card>
        <v-card-title class="d-flex align-center pa-6">
          <v-icon color="primary" class="mr-3">{{
            editId ? '$calendarEdit' : '$calendarPlus'
          }}</v-icon>
          <h1 class="page-title">
            {{ editId ? 'Edit gathering' : 'New gathering' }}
          </h1>
        </v-card-title>
        <v-divider />
        <v-card-text v-if="loading" class="pa-8">
          <v-progress-linear
            indeterminate
            color="primary"
            aria-label="Loading gathering"
          />
        </v-card-text>
        <v-card-text v-else class="pa-6">
          <v-form ref="gatheringForm" @submit.prevent="createGathering">
            <div class="section-label mb-2">When</div>
            <v-row dense class="mb-2">
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model="date"
                  type="date"
                  label="Date"
                  :rules="[validation.isRequired]"
                  prepend-inner-icon="$calendar"
                />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field
                  v-model="time"
                  type="time"
                  label="Start time"
                  :rules="[validation.isRequired]"
                  prepend-inner-icon="$clockOutline"
                />
              </v-col>
            </v-row>
            <v-alert
              v-if="isNewDate"
              type="info"
              variant="tonal"
              density="compact"
              class="mb-4"
            >
              Your guests will be told about the new date, and anyone who
              accepted will be asked again.
            </v-alert>
            <div class="section-label mb-2">Where</div>
            <v-text-field
              v-model="location"
              label="Location"
              placeholder="123 Oak St, or a game café"
              hint="Shared with your guests and added to calendar invites"
              persistent-hint
              :rules="[validation.isLocation]"
              prepend-inner-icon="$mapMarkerOutline"
              class="mb-2"
            />
            <div
              v-if="locationSuggestions.length"
              class="d-flex flex-wrap gap-2 mb-4"
            >
              <v-chip
                v-for="suggestion in locationSuggestions"
                :key="suggestion.key"
                size="small"
                link
                :color="suggestion.own ? 'primary' : undefined"
                :variant="suggestion.own ? 'tonal' : undefined"
                :prepend-icon="suggestion.own ? '$homeOutline' : '$history'"
                :closable="!suggestion.own"
                :title="suggestion.value"
                class="location-chip"
                @click="location = suggestion.value"
                @click:close="removeSavedLocation(suggestion.key)"
              >
                {{ suggestion.own ? 'My address' : suggestion.value }}
              </v-chip>
            </div>
            <div class="section-label mb-2">Details</div>
            <v-text-field
              v-model="maxGuests"
              type="number"
              label="Max guests"
              hint="Not counting you. 0 means no limit."
              persistent-hint
              :rules="[validation.isMaxGuests]"
              prepend-inner-icon="$accountMultipleOutline"
              class="mb-2"
            />
            <v-textarea
              v-model="notes"
              label="Notes for guests"
              placeholder="Bring snacks, park on the street…"
              rows="2"
              auto-grow
              counter="500"
              :rules="[validation.isNotes]"
              prepend-inner-icon="$noteTextOutline"
              class="mb-2"
            />
            <div class="section-label mb-2">Guests</div>
            <v-select
              v-model="selectedGuests"
              :items="friendItems"
              multiple
              chips
              closable-chips
              label="Invite friends"
              prepend-inner-icon="$accountGroup"
              :hint="
                friendItems.length
                  ? ''
                  : 'Add friends on the Friends page to invite them'
              "
              persistent-hint
              class="mb-2"
            />
            <div class="section-label mb-2 mt-4">Email invites</div>
            <div class="d-flex align-start gap-2 mb-2">
              <v-text-field
                v-model="emailInput"
                type="email"
                label="Invite by email address"
                prepend-inner-icon="$emailOutline"
                :hint="
                  emailInviteList.length >= MAX_EMAIL_INVITES
                    ? `Limit of ${MAX_EMAIL_INVITES} email invites per gathering reached`
                    : `Invite someone who doesn't have an account yet`
                "
                persistent-hint
                :disabled="emailInviteList.length >= MAX_EMAIL_INVITES"
                @keydown.enter.prevent="addEmailInvite"
              />
              <v-btn
                color="primary"
                variant="tonal"
                height="56"
                :disabled="
                  !emailInput.trim() ||
                  emailInviteList.length >= MAX_EMAIL_INVITES
                "
                class="flex-shrink-0"
                @click="addEmailInvite"
              >
                Add
              </v-btn>
            </div>
            <div
              v-if="emailInviteList.length"
              class="d-flex flex-wrap gap-2 mb-4"
            >
              <v-chip
                v-for="email in emailInviteList"
                :key="email"
                closable
                prepend-icon="$emailOutline"
                @click:close="removeEmailInvite(email)"
              >
                {{ email }}
              </v-chip>
            </div>
            <div v-else class="mb-2" />
            <div class="section-label mb-2">Games</div>
            <v-select
              v-model="selectedGameIds"
              :items="gameItems"
              multiple
              chips
              closable-chips
              label="Games to play"
              prepend-inner-icon="$rhombusSplit"
              :hint="
                gameItems.length
                  ? ''
                  : 'Add games on the Game collection page to pick them'
              "
              persistent-hint
              class="mb-6"
            >
              <template #item="{ props: itemProps, item }">
                <v-list-item v-bind="itemProps" :subtitle="item.subtitle" />
              </template>
            </v-select>
            <v-btn
              type="submit"
              block
              color="primary"
              size="large"
              :loading="saving"
            >
              <v-icon start>$calendarCheck</v-icon
              >{{ editId ? 'Save changes' : 'Create gathering' }}
            </v-btn>
          </v-form>
        </v-card-text>
      </v-card>
      <Snackbar ref="snackbar" />
    </v-col>
  </v-row>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ref as dbRef, get, push, set, update, remove } from 'firebase/database'
import Snackbar from '~/components/Snackbar.vue'
import helpers from '~/helpers/helpers'
import { buildGameItems, guestChanges } from '~/helpers/gatherings'
import { addressToLocation, savedLocationPlan } from '~/helpers/locations'
import routes from '~/helpers/routes'
import type {
  FormInstance,
  Game,
  Gathering,
  GatheringGame,
  GuestResponse,
} from '~/helpers/types'

// Edit (?id=) and new are separate forms: without a key per URL, Nuxt would
// keep the edit form open when the user moves on to "New gathering"
definePageMeta({ key: (route) => route.fullPath })

const userStore = useUserStore()
const router = useRouter()
const route = useRoute()
const nuxtApp = useNuxtApp()
const db = nuxtApp.$db
const logEvent = nuxtApp.$logEvent

const snackbar = ref<InstanceType<typeof Snackbar> | null>(null)
const gatheringForm = ref<FormInstance | null>(null)
const loading = ref(true)
const saving = ref(false)

const date = ref('')
const time = ref('')
const location = ref('')
const ownAddress = ref('')
const savedLocations = ref<Record<string, string>>({})

// Quick-fill chips under the Location field: the host's own profile address
// first, then previously used addresses (newest first)
const locationSuggestions = computed(() => {
  const suggestions: { key: string; value: string; own: boolean }[] = []
  const own = addressToLocation(ownAddress.value)
  if (own) suggestions.push({ key: 'own-address', value: own, own: true })
  const pastEntries = Object.entries(savedLocations.value)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, value]) => ({ key, value, own: false }))
  return [...suggestions, ...pastEntries]
})

async function removeSavedLocation(key: string) {
  const uid = userStore.user!.uid
  try {
    await remove(dbRef(db, `users/${uid}/savedLocations/${key}`))
    savedLocations.value = Object.fromEntries(
      Object.entries(savedLocations.value).filter(([k]) => k !== key)
    )
  } catch (err) {
    snackbar.value?.showSnackbarWithMessage(
      helpers.handleError(err).message,
      true
    )
  }
}
const notes = ref('')
const maxGuests = ref<number | string>(0)
const selectedGuests = ref<string[]>([])
const selectedGameIds = ref<string[]>([])
const friendItems = ref<{ title: string; value: string }[]>([])
const gameItems = ref<{ title: string; subtitle?: string; value: string }[]>(
  []
)
let gamesById: Record<string, GatheringGame> = {}

// Email invite state (non-user invitees)
const emailInput = ref('')
const emailInviteList = ref<string[]>([])
let existingEmailInvitesByKey: Record<string, string> = {}

// Mirrors EMAIL_INVITE_RATE_LIMIT_MAX in functions/src/index.ts — that limit
// is per host per hour, not per gathering, so it can't be enforced here
// exactly, but capping one gathering's own list at the same number means a
// single big invite round can never by itself exceed it and get some invites
// silently dropped server-side with no feedback.
const MAX_EMAIL_INVITES = 20

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// Returns false only when the field holds an invalid address or the list is
// already full (an empty field and a duplicate are both fine). Also called on
// submit, so an address typed into the field but never "Add"ed isn't silently
// dropped from the gathering.
function addEmailInvite(): boolean {
  const email = emailInput.value.trim().toLowerCase()
  if (!email) return true
  if (!isValidEmail(email)) {
    snackbar.value?.showSnackbarWithMessage(
      'Please enter a valid email address.',
      true
    )
    return false
  }
  if (
    !emailInviteList.value.includes(email) &&
    emailInviteList.value.length >= MAX_EMAIL_INVITES
  ) {
    snackbar.value?.showSnackbarWithMessage(
      `You can invite up to ${MAX_EMAIL_INVITES} people by email per gathering.`,
      true
    )
    return false
  }
  if (!emailInviteList.value.includes(email)) {
    emailInviteList.value.push(email)
  }
  emailInput.value = ''
  return true
}

function removeEmailInvite(email: string) {
  emailInviteList.value = emailInviteList.value.filter((e) => e !== email)
}

// Edit mode: /gatherings/new?id={gatheringId} prefills and updates in place
const editId = typeof route.query.id === 'string' ? route.query.id : null
const existingDatetime = ref('')
let existingGuestIds: string[] = []
const isNewDate = computed(
  () =>
    !!existingDatetime.value &&
    new Date(`${date.value}T${time.value}`).getTime() !==
      new Date(existingDatetime.value).getTime()
)

useHead({ title: editId ? 'Edit gathering' : 'New gathering' })

// Length limits mirror the .validate rules in database.rules.json
const validation = {
  isRequired: (v: string) => !!v || 'Required',
  isMaxGuests: (v: number | string) =>
    v == null ||
    v === '' ||
    (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1000) ||
    'Must be a whole number between 0 and 1000',
  isLocation: (v: string) =>
    !v || v.length <= 200 || 'Must be 200 characters or fewer',
  isNotes: (v: string) =>
    !v || v.length <= 500 || 'Must be 500 characters or fewer',
}

onMounted(async () => {
  const uid = userStore.user!.uid
  try {
    const [profileSnap, friendsSnap, collectionSnap, addressSnap, locsSnap] =
      await Promise.all([
        get(dbRef(db, `users/${uid}/maxPeople`)),
        get(dbRef(db, `users/${uid}/friends`)),
        get(dbRef(db, `users/${uid}/collection`)),
        get(dbRef(db, `users/${uid}/address`)),
        get(dbRef(db, `users/${uid}/savedLocations`)),
      ])

    ownAddress.value = addressSnap.val() ?? ''
    savedLocations.value = locsSnap.val() ?? {}

    // Hosts usually count themselves in maxPeople, hence the -1 default
    const maxPeople = profileSnap.val()
    if (typeof maxPeople === 'number' && maxPeople > 0)
      maxGuests.value = maxPeople - 1

    const friendIds: Record<string, true> | null = friendsSnap.val()
    // Also read each friend's collection (mutual friends can, per the
    // security rules) so the Games select can offer their games too.
    const friendCollections: { name: string; games: Game[] }[] = []
    if (friendIds) {
      const friendEntries = await Promise.all(
        Object.keys(friendIds).map(async (friendId) => {
          const [nameSnap, friendCollectionSnap] = await Promise.all([
            get(dbRef(db, `profiles/${friendId}/name`)),
            get(dbRef(db, `users/${friendId}/collection`)),
          ])
          const name = nameSnap.val() ?? 'Unknown player'
          const friendCollection: Record<string, Game> | null =
            friendCollectionSnap.val()
          if (friendCollection) {
            friendCollections.push({
              name,
              games: Object.values(friendCollection),
            })
          }
          return { title: name, value: friendId }
        })
      )
      friendItems.value = friendEntries.sort((a, b) =>
        a.title.localeCompare(b.title)
      )
    }

    const collection: Record<string, Game> | null = collectionSnap.val()
    const built = buildGameItems(
      collection ? Object.values(collection) : [],
      friendCollections
    )
    gamesById = built.gamesById
    gameItems.value = built.items

    if (editId) {
      // non-participants get a permission error rather than a null read
      const gathering: Gathering | null = await get(
        dbRef(db, `gatherings/${editId}`)
      )
        .then((snap) => snap.val())
        .catch(() => null)
      if (!gathering || gathering.host !== uid) {
        snackbar.value?.showSnackbarWithMessage('Gathering not found.', true)
        await router.replace(routes.calendar)
        return
      }
      existingGuestIds = Object.keys(gathering.guests ?? {})
      existingEmailInvitesByKey = gathering.emailInvites ?? {}
      emailInviteList.value = Object.values(existingEmailInvitesByKey).map(
        (e) => e.toLowerCase()
      )
      existingDatetime.value = gathering.datetime
      const dt = new Date(gathering.datetime)
      const pad = (n: number) => String(n).padStart(2, '0')
      date.value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
      time.value = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`
      location.value = gathering.location ?? ''
      notes.value = gathering.notes ?? ''
      maxGuests.value = gathering.maxGuests
      selectedGuests.value = [...existingGuestIds]
      selectedGameIds.value = (gathering.games ?? []).map((game) => game.id)
      // Keep invited guests visible even if they are no longer friends
      for (const guestId of selectedGuests.value) {
        if (!friendItems.value.some((friend) => friend.value === guestId)) {
          const nameSnap = await get(dbRef(db, `profiles/${guestId}/name`))
          friendItems.value.push({
            title: nameSnap.val() ?? 'Unknown player',
            value: guestId,
          })
        }
      }
      // Keep selections visible even if a game has since left the collection
      for (const game of gathering.games ?? []) {
        if (!gamesById[game.id]) {
          gamesById[game.id] = game
          gameItems.value.push({ title: game.name, value: game.id })
        }
      }
    }
  } catch (err) {
    snackbar.value?.showSnackbarWithMessage(
      helpers.handleError(err).message,
      true
    )
  } finally {
    loading.value = false
  }
})

// Whoever accepted the old date has to answer for a new one. Read at save time,
// to include guests who accepted since the form loaded.
async function acceptedGuestIds(gatheringId: string): Promise<string[]> {
  const snapshot = await get(dbRef(db, `gatherings/${gatheringId}/guests`))
  const guests: Record<string, GuestResponse> = snapshot.val() ?? {}
  return Object.keys(guests).filter((id) => guests[id] === 'accepted')
}

async function createGathering() {
  // Flush a typed-but-not-added email invite into the list; abort the save if
  // it's invalid so the error isn't lost behind a successful-looking save.
  if (!addEmailInvite()) return
  const result = await gatheringForm.value?.validate()
  if (!result?.valid) return
  const datetime = new Date(`${date.value}T${time.value}`)
  if (Number.isNaN(datetime.getTime())) {
    snackbar.value?.showSnackbarWithMessage(
      'Please enter a valid date and time.',
      true
    )
    return
  }
  if (datetime.getTime() < Date.now()) {
    snackbar.value?.showSnackbarWithMessage(
      'The gathering must be in the future.',
      true
    )
    return
  }
  saving.value = true
  try {
    const uid = userStore.user!.uid
    const details = {
      datetime: datetime.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      maxGuests: Number(maxGuests.value || 0),
      // null (not undefined) so clearing the field on edit deletes the old
      // value — update() ignores absent keys but applies nulls as deletes
      location: location.value.trim() || null,
      notes: notes.value.trim() || null,
      games: selectedGameIds.value.map((id) => ({
        id,
        name: gamesById[id]?.name ?? 'Unknown game',
      })),
    }
    const guests = guestChanges(existingGuestIds, selectedGuests.value)
    // The userGatherings index drives each participant's calendar. It can't
    // be written in the same atomic update as the gathering — the rules
    // validate index entries against the gathering as it exists *before* the
    // write — so the gathering is written first, then the index.
    let gatheringId = editId
    if (editId) {
      const askAgain = isNewDate.value ? await acceptedGuestIds(editId) : []
      // Only what the host changed: guests may have answered or joined since
      // the form loaded, and writing the whole list would undo that
      await update(dbRef(db, `gatherings/${editId}`), {
        ...details,
        ...Object.fromEntries([
          ...[...askAgain, ...guests.added].map((guestId) => [
            `guests/${guestId}`,
            'invited',
          ]),
          ...guests.removed.map((guestId) => [`guests/${guestId}`, null]),
        ]),
      })
    } else {
      const gathering: Gathering = {
        ...details,
        state: 'pending',
        initiator: uid,
        host: uid,
        guests: Object.fromEntries(
          guests.added.map((guestId) => [guestId, 'invited' as const])
        ),
      }
      const gatheringRef = push(dbRef(db, 'gatherings'))
      await set(gatheringRef, gathering)
      gatheringId = gatheringRef.key
    }
    const indexUpdates: Record<string, true | null> = {
      [`userGatherings/${uid}/${gatheringId}`]: true,
    }
    for (const guestId of guests.added) {
      indexUpdates[`userGatherings/${guestId}/${gatheringId}`] = true
    }
    for (const guestId of guests.removed) {
      indexUpdates[`userGatherings/${guestId}/${gatheringId}`] = null
    }
    await update(dbRef(db), indexUpdates)

    // Sync email invites: delete removed ones, push new ones
    // (onGatheringEmailInvite Cloud Function fires only for genuinely new entries)
    const originalEmails = new Set(
      Object.values(existingEmailInvitesByKey).map((e) => e.toLowerCase())
    )
    const currentEmails = new Set(emailInviteList.value)
    const emailDeleteOps = Object.entries(existingEmailInvitesByKey)
      .filter(([, email]) => !currentEmails.has(email.toLowerCase()))
      .map(([key]) =>
        remove(dbRef(db, `gatherings/${gatheringId}/emailInvites/${key}`))
      )
    const emailAddOps = emailInviteList.value
      .filter((email) => !originalEmails.has(email))
      .map((email) =>
        set(push(dbRef(db, `gatherings/${gatheringId}/emailInvites`)), email)
      )
    await Promise.all([...emailDeleteOps, ...emailAddOps])

    // Remember the address for future gatherings (skips the host's own
    // address and duplicates, evicts the oldest past the cap). Best-effort:
    // a failure here must not surface as a failed gathering save.
    const plan = savedLocationPlan(
      savedLocations.value,
      location.value,
      ownAddress.value
    )
    if (plan.save) {
      const locationOps: Record<string, string | null> = Object.fromEntries(
        plan.removeKeys.map((key) => [`users/${uid}/savedLocations/${key}`, null])
      )
      const newKey = push(dbRef(db, `users/${uid}/savedLocations`)).key
      locationOps[`users/${uid}/savedLocations/${newKey}`] =
        location.value.trim()
      await update(dbRef(db), locationOps).catch(() => {})
    }

    logEvent(editId ? 'edit_gathering' : 'create_gathering', {
      guests: selectedGuests.value.length,
      games: selectedGameIds.value.length,
      emailInvites: emailInviteList.value.length,
    })
    await router.push(routes.calendar)
  } catch (err) {
    snackbar.value?.showSnackbarWithMessage(
      helpers.handleError(err).message,
      true
    )
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
/* Long saved addresses ellipsize instead of overflowing the card */
.location-chip {
  max-width: 100%;
}

.location-chip :deep(.v-chip__content) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Blend browser-native date/time controls with the warm Vuetify styling */
:deep(input[type='date']),
:deep(input[type='time']) {
  color-scheme: dark;
  color: rgba(240, 223, 196, 0.92);
}

:deep(input[type='date']::-webkit-calendar-picker-indicator),
:deep(input[type='time']::-webkit-calendar-picker-indicator) {
  filter: invert(70%) sepia(60%) saturate(400%) hue-rotate(10deg)
    brightness(90%);
  cursor: pointer;
  opacity: 0.7;
}
</style>
