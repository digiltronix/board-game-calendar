<template>
  <v-row justify="center">
    <v-col cols="12" sm="11" md="9" lg="6">
      <v-card>
        <v-card-title class="d-flex align-center pa-6">
          <v-icon color="primary" class="mr-3">$calendar</v-icon>
          <h1 class="page-title">Calendar</h1>
          <v-spacer />
          <v-btn
            variant="elevated"
            color="primary"
            size="small"
            :to="routes.newGathering"
          >
            <v-icon start>$calendarPlus</v-icon>New
          </v-btn>
        </v-card-title>
        <v-divider />
        <v-alert
          v-if="refusedInvite"
          type="warning"
          variant="tonal"
          closable
          class="ma-6 mb-0"
          @click:close="refusedInvite = null"
        >
          <template v-if="refusedInvite.unverified">
            This account has no verified email address, so we can't tell whether
            the invite is yours. To answer it, sign in with Google, using the
            address it was sent to.
          </template>
          <template v-else>
            We couldn't find this invite for
            {{ userStore.user?.email ?? 'this account' }}. If it was sent to
            another address, switch to that account.
          </template>
          <div class="event-actions mt-2">
            <v-btn size="small" color="primary" @click="switchAccount">
              Switch account
            </v-btn>
          </div>
        </v-alert>
        <v-card-text v-if="linkedInvite" class="pa-8">
          <v-progress-linear
            indeterminate
            color="primary"
            aria-label="Answering the invite"
          />
          <div class="empty-desc text-center mt-4">
            {{
              linkedInvite.response === 'accepted'
                ? 'Accepting the invite…'
                : 'Declining the invite…'
            }}
          </div>
        </v-card-text>
        <v-card-text
          v-else-if="isEmpty && (loading || loadingEmailInvites)"
          class="pa-8"
        >
          <v-progress-linear
            indeterminate
            color="primary"
            aria-label="Loading gatherings"
          />
        </v-card-text>
        <v-card-text v-else-if="isEmpty" class="pa-6">
          <div class="empty-state">
            <v-icon size="64" color="primary" class="mb-4" style="opacity: 0.3"
              >$calendarBlankOutline</v-icon
            >
            <div class="empty-title">No gatherings yet</div>
            <div class="empty-desc">
              Host a game night or get invited to one, and it will show up here.
            </div>
            <v-btn
              variant="elevated"
              color="primary"
              class="mt-4"
              :to="routes.newGathering"
            >
              <v-icon start>$calendarPlus</v-icon>New gathering
            </v-btn>
          </div>
        </v-card-text>
        <v-card-text v-else class="pa-6">
          <template v-if="pendingEmailInvites.length">
            <div class="section-label mb-3">Pending invites</div>
            <div
              v-for="invite in pendingEmailInvites"
              :key="invite.gatheringId"
              class="event-item pa-5 mb-4"
            >
              <div class="d-flex align-center flex-wrap gap-3 mb-3">
                <v-chip color="warning" size="small" variant="tonal">
                  Invited
                </v-chip>
                <span class="event-line"
                  ><v-icon size="16" class="mr-1">$clockOutline</v-icon
                  >{{ formatDatetime(invite.datetime) }}</span
                >
                <v-chip v-if="invite.isFull" size="small" variant="tonal">
                  Full
                </v-chip>
              </div>
              <div class="event-line mb-3">
                <v-icon size="16" class="mr-1">$account</v-icon>Hosted by
                {{ invite.host }}
              </div>
              <div
                v-if="invite.location"
                class="event-line event-line--text mb-3"
              >
                <v-icon size="16" class="mr-1">$mapMarkerOutline</v-icon>
                <span class="event-text">{{ invite.location }}</span>
              </div>
              <div v-if="invite.games.length" class="event-line mb-3">
                <v-icon size="16" class="mr-1">$rhombusSplit</v-icon>
                <v-chip
                  v-for="game in invite.games"
                  :key="game"
                  size="x-small"
                  variant="outlined"
                  class="mr-1"
                  >{{ game }}</v-chip
                >
              </div>
              <div class="event-actions">
                <v-btn
                  density="compact"
                  size="small"
                  variant="text"
                  color="success"
                  :loading="answering.has(invite.gatheringId)"
                  :disabled="answering.has(invite.gatheringId) || invite.isFull"
                  @click.stop="respondToEmailInvite(invite, 'accepted')"
                >
                  <v-icon start>$checkCircle</v-icon>Accept
                </v-btn>
                <v-btn
                  density="compact"
                  size="small"
                  variant="text"
                  color="error"
                  :loading="answering.has(invite.gatheringId)"
                  :disabled="answering.has(invite.gatheringId)"
                  @click.stop="respondToEmailInvite(invite, 'declined')"
                >
                  <v-icon start>$closeCircle</v-icon>Decline
                </v-btn>
              </div>
            </div>
          </template>

          <template v-if="hosting.length">
            <div class="section-label mb-3">Hosting</div>
            <div
              v-for="gathering in hosting"
              :key="gathering.id"
              class="event-item pa-5 mb-4"
            >
              <div class="d-flex align-center flex-wrap gap-3 mb-3">
                <v-chip
                  :color="stateColor(gathering.state)"
                  size="small"
                  variant="tonal"
                  class="text-capitalize"
                  >{{ gathering.state }}</v-chip
                >
                <span class="event-line"
                  ><v-icon size="16" class="mr-1">$clockOutline</v-icon
                  >{{ formatDatetime(gathering.datetime) }}</span
                >
                <v-chip v-if="isFull(gathering)" size="small" variant="tonal">
                  Full
                </v-chip>
              </div>
              <div
                v-if="gathering.location"
                class="event-line event-line--text mb-3"
              >
                <v-icon size="16" class="mr-1">$mapMarkerOutline</v-icon>
                <span class="event-text">{{ gathering.location }}</span>
              </div>
              <div
                v-if="gathering.notes"
                class="event-line event-line--text mb-3"
              >
                <v-icon size="16" class="mr-1">$noteTextOutline</v-icon>
                <span class="event-text">{{ gathering.notes }}</span>
              </div>
              <div v-if="gathering.games?.length" class="event-line mb-3">
                <v-icon size="16" class="mr-1">$rhombusSplit</v-icon>
                <v-chip
                  v-for="game in gathering.games"
                  :key="game.id"
                  size="x-small"
                  variant="outlined"
                  class="mr-1"
                  >{{ game.name }}</v-chip
                >
              </div>
              <div
                v-if="guestEntries(gathering).length"
                class="event-line mb-3"
              >
                <v-icon size="16" class="mr-1">$accountGroup</v-icon>
                <v-chip
                  v-for="guest in guestEntries(gathering)"
                  :key="guest.id"
                  size="x-small"
                  :color="responseColor(guest.response)"
                  variant="tonal"
                  class="mr-1"
                >
                  <v-icon start size="12">{{
                    responseIcon(guest.response)
                  }}</v-icon
                  >{{ guest.name }}
                </v-chip>
              </div>
              <div v-else class="event-line mb-3">
                <v-icon size="16" class="mr-1">$accountGroup</v-icon>No guests
                invited yet
              </div>
              <div class="event-actions">
                <v-btn
                  v-if="gathering.state === 'pending'"
                  density="compact"
                  size="small"
                  variant="text"
                  color="success"
                  @click.stop="setState(gathering, 'confirmed')"
                >
                  <v-icon start>$checkCircle</v-icon>Confirm
                </v-btn>
                <v-menu v-if="gathering.state !== 'canceled'">
                  <template #activator="{ props }">
                    <v-btn
                      v-bind="props"
                      density="compact"
                      size="small"
                      variant="text"
                      color="accent"
                    >
                      <v-icon start>$calendarExport</v-icon>Add to calendar
                    </v-btn>
                  </template>
                  <v-list density="compact">
                    <v-list-item
                      prepend-icon="$google"
                      title="Google Calendar"
                      @click="addToGoogle(gathering)"
                    />
                    <v-list-item
                      prepend-icon="$calendarArrowRight"
                      title="Apple / Outlook (.ics)"
                      @click="addToApple(gathering)"
                    />
                  </v-list>
                </v-menu>
                <v-btn
                  v-if="gathering.state !== 'canceled'"
                  density="compact"
                  size="small"
                  variant="text"
                  color="accent"
                  @click.stop="editGathering(gathering)"
                >
                  <v-icon start>$pencil</v-icon>Edit
                </v-btn>
                <v-btn
                  v-if="gathering.state !== 'canceled'"
                  density="compact"
                  size="small"
                  variant="text"
                  color="error"
                >
                  <v-icon start>$cancel</v-icon>Cancel
                  <v-dialog activator="parent" max-width="420">
                    <template #default="{ isActive }">
                      <v-card title="Cancel this gathering?">
                        <v-card-text>
                          {{ formatDatetime(gathering.datetime) }}.
                          {{ whoHearsOfCancellation(gathering) }}
                          You can't undo this.
                        </v-card-text>
                        <v-card-actions>
                          <v-spacer />
                          <v-btn variant="text" @click="isActive.value = false">
                            Keep gathering
                          </v-btn>
                          <v-btn
                            variant="elevated"
                            color="error"
                            @click="setState(gathering, 'canceled')"
                          >
                            Cancel gathering
                          </v-btn>
                        </v-card-actions>
                      </v-card>
                    </template>
                  </v-dialog>
                </v-btn>
                <v-btn
                  v-else
                  density="compact"
                  size="small"
                  variant="text"
                  color="error"
                  @click.stop="deleteGathering(gathering)"
                >
                  <v-icon start>$delete</v-icon>Delete
                </v-btn>
              </div>
            </div>
          </template>

          <template v-if="invited.length">
            <div class="section-label mb-3" :class="{ 'mt-4': hosting.length }">
              Invited
            </div>
            <div
              v-for="gathering in invited"
              :key="gathering.id"
              class="event-item pa-5 mb-4"
            >
              <div class="d-flex align-center flex-wrap gap-3 mb-3">
                <v-chip
                  :color="stateColor(gathering.state)"
                  size="small"
                  variant="tonal"
                  class="text-capitalize"
                  >{{ gathering.state }}</v-chip
                >
                <v-chip
                  :color="responseColor(myResponse(gathering))"
                  size="small"
                  variant="tonal"
                  >{{ responseLabel(myResponse(gathering)) }}</v-chip
                >
                <span class="event-line"
                  ><v-icon size="16" class="mr-1">$clockOutline</v-icon
                  >{{ formatDatetime(gathering.datetime) }}</span
                >
                <v-chip v-if="isFull(gathering)" size="small" variant="tonal">
                  Full
                </v-chip>
              </div>
              <div class="event-line mb-3">
                <v-icon size="16" class="mr-1">$account</v-icon>Hosted by
                {{ names[gathering.host] ?? '…' }}
              </div>
              <div
                v-if="gathering.location"
                class="event-line event-line--text mb-3"
              >
                <v-icon size="16" class="mr-1">$mapMarkerOutline</v-icon>
                <span class="event-text">{{ gathering.location }}</span>
              </div>
              <div
                v-if="gathering.notes"
                class="event-line event-line--text mb-3"
              >
                <v-icon size="16" class="mr-1">$noteTextOutline</v-icon>
                <span class="event-text">{{ gathering.notes }}</span>
              </div>
              <div v-if="gathering.games?.length" class="event-line mb-3">
                <v-icon size="16" class="mr-1">$rhombusSplit</v-icon>
                <v-chip
                  v-for="game in gathering.games"
                  :key="game.id"
                  size="x-small"
                  variant="outlined"
                  class="mr-1"
                  >{{ game.name }}</v-chip
                >
              </div>
              <div v-if="gathering.state !== 'canceled'" class="event-actions">
                <v-btn
                  density="compact"
                  size="small"
                  :variant="
                    myResponse(gathering) === 'accepted' ? 'tonal' : 'text'
                  "
                  color="success"
                  :loading="answering.has(gathering.id)"
                  :disabled="
                    answering.has(gathering.id) ||
                    (isFull(gathering) && myResponse(gathering) !== 'accepted')
                  "
                  @click.stop="respond(gathering, 'accepted')"
                >
                  <v-icon start>$checkCircle</v-icon>Accept
                </v-btn>
                <v-btn
                  density="compact"
                  size="small"
                  :variant="
                    myResponse(gathering) === 'declined' ? 'tonal' : 'text'
                  "
                  color="error"
                  :loading="answering.has(gathering.id)"
                  :disabled="answering.has(gathering.id)"
                  @click.stop="respond(gathering, 'declined')"
                >
                  <v-icon start>$closeCircle</v-icon>Decline
                </v-btn>
                <v-menu>
                  <template #activator="{ props }">
                    <v-btn
                      v-bind="props"
                      density="compact"
                      size="small"
                      variant="text"
                      color="accent"
                    >
                      <v-icon start>$calendarExport</v-icon>Add to calendar
                    </v-btn>
                  </template>
                  <v-list density="compact">
                    <v-list-item
                      prepend-icon="$google"
                      title="Google Calendar"
                      @click="addToGoogle(gathering)"
                    />
                    <v-list-item
                      prepend-icon="$calendarArrowRight"
                      title="Apple / Outlook (.ics)"
                      @click="addToApple(gathering)"
                    />
                  </v-list>
                </v-menu>
              </div>
            </div>
          </template>

          <div
            v-if="
              !hosting.length && !invited.length && !pendingEmailInvites.length
            "
            class="empty-desc text-center py-4"
          >
            No upcoming gatherings — host one or get invited.
          </div>

          <template v-if="past.length">
            <v-divider class="my-4" />
            <v-btn
              variant="text"
              color="accent"
              size="small"
              :aria-expanded="showPast ? 'true' : 'false'"
              @click="showPast = !showPast"
            >
              <v-icon start>{{
                showPast ? '$chevronUp' : '$chevronDown'
              }}</v-icon>
              Past gatherings ({{ past.length }})
            </v-btn>
            <template v-if="showPast">
              <div
                v-for="gathering in past"
                :key="gathering.id"
                class="event-item event-item--past pa-5 mb-4 mt-3"
              >
                <div class="d-flex align-center flex-wrap gap-3 mb-3">
                  <v-chip
                    :color="stateColor(gathering.state)"
                    size="small"
                    variant="tonal"
                    class="text-capitalize"
                    >{{ gathering.state }}</v-chip
                  >
                  <span class="event-line"
                    ><v-icon size="16" class="mr-1">$clockOutline</v-icon
                    >{{ formatDatetime(gathering.datetime) }}</span
                  >
                </div>
                <div v-if="gathering.host !== uid" class="event-line mb-3">
                  <v-icon size="16" class="mr-1">$account</v-icon>Hosted by
                  {{ names[gathering.host] ?? '…' }}
                </div>
                <div v-if="gathering.games?.length" class="event-line mb-3">
                  <v-icon size="16" class="mr-1">$rhombusSplit</v-icon>
                  <v-chip
                    v-for="game in gathering.games"
                    :key="game.id"
                    size="x-small"
                    variant="outlined"
                    class="mr-1"
                    >{{ game.name }}</v-chip
                  >
                </div>
                <div class="event-actions">
                  <v-btn
                    v-if="gathering.host === uid"
                    density="compact"
                    size="small"
                    variant="text"
                    color="error"
                    @click.stop="deleteGathering(gathering)"
                  >
                    <v-icon start>$delete</v-icon>Delete
                  </v-btn>
                  <v-btn
                    v-else
                    density="compact"
                    size="small"
                    variant="text"
                    color="error"
                    @click.stop="removeFromMyCalendar(gathering)"
                  >
                    <v-icon start>$delete</v-icon>Remove
                  </v-btn>
                </div>
              </div>
            </template>
          </template>
        </v-card-text>
      </v-card>
      <Snackbar ref="snackbar" />
    </v-col>
  </v-row>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ref as dbRef, update, set, remove } from 'firebase/database'
import { httpsCallable } from 'firebase/functions'
import Snackbar from '~/components/Snackbar.vue'
import helpers from '~/helpers/helpers'
import routes from '~/helpers/routes'
import {
  isFull,
  splitGatherings,
  stateColor,
  responseColor,
  responseIcon,
  responseLabel,
  formatDatetime,
  type GatheringWithId,
} from '~/helpers/gatherings'
import {
  googleCalendarUrl,
  downloadIcs,
  toCalendarEventInput,
} from '~/helpers/calendar'
import type { Gathering, GatheringState, GuestResponse } from '~/helpers/types'

useHead({ title: 'Calendar' })

// Returned by the listMyEmailInvites Cloud Function — a lightweight summary
// (not a full Gathering) for an emailInvites entry the signed-in user's
// verified address matches, found via emailInviteIndex rather than the exact
// Accept/Decline link from the invite email.
type EmailInviteSummary = {
  gatheringId: string
  host: string
  datetime: string
  timezone?: string
  location?: string
  isFull: boolean
  games: string[]
}

const userStore = useUserStore()
const router = useRouter()
const route = useRoute()
const nuxtApp = useNuxtApp()
const db = nuxtApp.$db
const logEvent = nuxtApp.$logEvent
const functions = nuxtApp.$functions

const snackbar = ref<InstanceType<typeof Snackbar> | null>(null)

const uid = userStore.user!.uid
const { gatherings, loading } = useMyGatherings(uid, showError)
const { names, resolveNames, guestEntries } = useGatheringDisplay()

// Invites found via listMyEmailInvites
const pendingEmailInvites = ref<EmailInviteSummary[]>([])
const loadingEmailInvites = ref(true)
// Gatherings whose invitation is being answered
const answering = ref<Set<string>>(new Set())

// An invite email's "Accept"/"Decline" button opens
// /calendar?id={gatheringId}&respond=accepted|declined
type LinkedInvite = { id: string; response: GuestResponse }
// The answer from such a link, until it is saved or refused
const linkedInvite = ref(readLinkedInvite())
// A link that the signed-in account can't answer, because its email address
// isn't verified or isn't the invited one
const refusedInvite = ref<(LinkedInvite & { unverified: boolean }) | null>(null)

function readLinkedInvite(): LinkedInvite | null {
  const { id, respond } = route.query
  if (typeof id !== 'string') return null
  if (respond !== 'accepted' && respond !== 'declined') return null
  return { id, response: respond }
}

function showError(err: unknown) {
  snackbar.value?.showSnackbarWithMessage(
    helpers.handleError(err).message,
    true
  )
}

function appUrl(): string {
  return window.location.origin
}

function calendarInput(gathering: GatheringWithId) {
  return toCalendarEventInput(gathering, names.value[gathering.host])
}

function addToGoogle(gathering: GatheringWithId) {
  window.open(
    googleCalendarUrl(calendarInput(gathering), appUrl()),
    '_blank',
    'noopener'
  )
  logEvent('gathering_add_to_calendar', { provider: 'google' })
}

function addToApple(gathering: GatheringWithId) {
  downloadIcs(calendarInput(gathering), appUrl())
  logEvent('gathering_add_to_calendar', { provider: 'ics' })
}

// The past/upcoming cutoff is fixed at page load; fine for a page visit.
const loadedAt = new Date()
const sections = computed(() =>
  splitGatherings(gatherings.value, uid, loadedAt)
)
const hosting = computed(() => sections.value.hosting)
const invited = computed(() => sections.value.invited)
const past = computed(() => sections.value.past)
const isEmpty = computed(
  () =>
    !hosting.value.length &&
    !invited.value.length &&
    !past.value.length &&
    !pendingEmailInvites.value.length
)
const showPast = ref(false)

watch(sections, (value) => {
  void resolveNames(value)
})

// Saves the user's answer through the answerInvite Cloud Function, which holds
// the gathering to its maximum. Resolves to null when saved, otherwise to the
// function's error code and a message for the user.
async function answerInvite(
  gatheringId: string,
  response: GuestResponse
): Promise<{ code?: string; message: string } | null> {
  answering.value.add(gatheringId)
  try {
    const fn = httpsCallable<
      { gatheringId: string; response: string },
      { success: boolean }
    >(functions, 'answerInvite')
    await fn({ gatheringId, response })
    return null
  } catch (err) {
    const code = (err as { code?: string })?.code
    const message =
      code === 'functions/not-found'
        ? 'No invitation found for your account.'
        : helpers.handleError(err).message
    return { code, message }
  } finally {
    answering.value.delete(gatheringId)
  }
}

function showResponseSaved(response: GuestResponse) {
  snackbar.value?.showSnackbarWithMessage(
    response === 'accepted'
      ? 'You accepted the invitation.'
      : 'You declined the invitation.',
    false
  )
}

// Must run once the gatherings have loaded: a host who opens the link from a
// forwarded email has nothing to answer.
async function answerLinkedInvite({ id, response }: LinkedInvite) {
  if (gatherings.value.some((g) => g.id === id && g.host === uid)) return
  const failure = await answerInvite(id, response)
  if (!failure) {
    logEvent('gathering_rsvp', { response, source: 'email_invite_link' })
    showResponseSaved(response)
  } else if (failure.code === 'functions/not-found') {
    refusedInvite.value = { id, response, unverified: false }
  } else if (failure.code === 'functions/permission-denied') {
    refusedInvite.value = { id, response, unverified: true }
  } else {
    snackbar.value?.showSnackbarWithMessage(failure.message, true)
  }
}

// Signs out and comes back to the same invite link after signing in again
async function switchAccount() {
  if (!refusedInvite.value) return
  const { id, response } = refusedInvite.value
  const inviteLink = router.resolve({
    path: routes.calendar,
    query: { id, respond: response },
  }).fullPath
  await userStore.signOut()
  await router.push({ path: routes.signIn, query: { redirect: inviteLink } })
}

// Finds emailInvites the signed-in verified address matches, for guests who
// never clicked the exact Accept/Decline link (signed up separately, lost the
// email, and so on). Best-effort — a failure here shouldn't block the rest of
// the calendar.
async function loadEmailInvites() {
  try {
    const fn = httpsCallable<unknown, { invites: EmailInviteSummary[] }>(
      functions,
      'listMyEmailInvites'
    )
    const result = await fn()
    pendingEmailInvites.value = result.data.invites ?? []
  } catch (err) {
    helpers.handleError(err)
  } finally {
    loadingEmailInvites.value = false
  }
}

async function respondToEmailInvite(
  invite: EmailInviteSummary,
  response: GuestResponse
) {
  const failure = await answerInvite(invite.gatheringId, response)
  if (failure) {
    snackbar.value?.showSnackbarWithMessage(failure.message, true)
    return
  }
  pendingEmailInvites.value = pendingEmailInvites.value.filter(
    (i) => i.gatheringId !== invite.gatheringId
  )
  logEvent('gathering_rsvp', { response, source: 'email_invite_inbox' })
  showResponseSaved(response)
}

watch(
  loading,
  async () => {
    if (linkedInvite.value) {
      await answerLinkedInvite(linkedInvite.value)
      linkedInvite.value = null
      // Unless the user has moved on, drop the answered link from the URL
      if (router.currentRoute.value.query.respond)
        await router.replace({ path: routes.calendar })
    }
    // After the link is answered, so its invite isn't listed as pending too
    await loadEmailInvites()
  },
  { once: true }
)

// Only for gatherings the user is a guest of, as in the "Invited" section
function myResponse(gathering: Gathering): GuestResponse {
  return gathering.guests![uid]!
}

// As onGatheringStateChange in functions/src/index.ts does it
function whoHearsOfCancellation(gathering: Gathering): string {
  const count = guestEntries(gathering).filter(
    ({ response }) => response !== 'declined'
  ).length
  if (!count) return ''
  return `${count} ${count === 1 ? 'person' : 'people'} will get an email.`
}

async function setState(gathering: GatheringWithId, state: GatheringState) {
  try {
    await update(dbRef(db, `gatherings/${gathering.id}`), { state })
    logEvent('gathering_state_changed', { state })
  } catch (err) {
    showError(err)
  }
}

async function respond(
  gathering: GatheringWithId,
  response: GuestResponse
): Promise<boolean> {
  try {
    await set(dbRef(db, `gatherings/${gathering.id}/guests/${uid}`), response)
    logEvent('gathering_rsvp', { response })
    return true
  } catch (err) {
    showError(err)
    return false
  }
}

async function deleteGathering(gathering: GatheringWithId) {
  try {
    // one atomic update: the rules check the pre-delete gathering, so the
    // index entries can be removed alongside it
    const updates: Record<string, null> = {
      [`gatherings/${gathering.id}`]: null,
      [`userGatherings/${uid}/${gathering.id}`]: null,
    }
    for (const guestUid of Object.keys(gathering.guests ?? {})) {
      updates[`userGatherings/${guestUid}/${gathering.id}`] = null
    }
    await update(dbRef(db), updates)
    logEvent('gathering_deleted')
  } catch (err) {
    showError(err)
  }
}

function editGathering(gathering: GatheringWithId) {
  router.push({ path: routes.newGathering, query: { id: gathering.id } })
}

// Guests can always delete their own index entry (the same rule that backs
// dangling-pointer cleanup); the index listener then drops the gathering.
async function removeFromMyCalendar(gathering: GatheringWithId) {
  try {
    await remove(dbRef(db, `userGatherings/${uid}/${gathering.id}`))
    logEvent('gathering_removed_from_calendar')
  } catch (err) {
    showError(err)
  }
}
</script>

<style scoped>
.event-item {
  border-radius: 10px;
  background: rgba(200, 134, 10, 0.04);
  border: 1px solid rgba(200, 134, 10, 0.12);
  box-shadow: inset 0 1px 0 rgba(240, 223, 196, 0.04);
  transition: all 0.2s ease;
  animation: deal-in 0.35s ease both;
}
.event-item:hover {
  background: rgba(200, 134, 10, 0.08);
  border-color: rgba(200, 134, 10, 0.22);
  transform: translateY(-2px);
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.35),
    0 1px 4px rgba(200, 134, 10, 0.1);
}
/* Past gatherings are history: recede the card chrome (bg/border) only —
   dimming the content via opacity drops error/success chips below AA contrast */
.event-item--past,
.event-item--past:hover {
  background: rgba(200, 134, 10, 0.02);
  border-color: rgba(200, 134, 10, 0.08);
  transform: none;
  box-shadow: none;
}
.event-line {
  font-size: 0.98rem;
  line-height: 1.5;
  color: rgba(240, 223, 196, 0.85);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
/* Free-text lines (location, notes): keep the icon and text side by side and
   let long text word-wrap with a hanging indent instead of orphaning the icon */
.event-line--text {
  flex-wrap: nowrap;
  align-items: flex-start;
}
.event-line--text .v-icon {
  margin-top: 3px; /* optically centers the 16px icon on the first text line */
}
.event-line--text .event-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
/* Slightly larger, more legible chips inside the event cards */
.event-item :deep(.v-chip) {
  font-size: 0.8rem !important;
}
/* A touch more room around the action buttons */
.event-item .event-actions {
  gap: 6px;
  margin-top: 12px;
}
</style>
