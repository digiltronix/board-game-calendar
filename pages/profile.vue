<template>
  <v-row justify="center">
    <v-col cols="12" sm="11" md="9" lg="6">
      <v-card>
        <v-card-title class="d-flex align-center pa-6">
          <v-icon color="primary" class="mr-3">$accountCircle</v-icon>
          <h1 class="page-title">Profile</h1>
          <v-spacer />
          <v-btn
            v-if="!editable && !loading"
            variant="elevated"
            color="primary"
            size="small"
            @click.stop="startEditing"
          >
            <v-icon start>$pencil</v-icon>Edit
          </v-btn>
          <v-btn
            v-if="editable"
            variant="elevated"
            color="success"
            size="small"
            @click.stop="updateProfile"
          >
            <v-icon start>$contentSave</v-icon>Save
          </v-btn>
        </v-card-title>
        <v-divider />
        <v-card-text v-if="loading" class="pa-8">
          <v-progress-linear
            indeterminate
            color="primary"
            aria-label="Loading profile"
          />
        </v-card-text>
        <v-card-text v-else-if="editable" class="pa-6">
          <v-form ref="profileForm">
            <v-text-field
              v-model="form.name"
              :label="labels.name"
              :rules="[validation.isRequired]"
              prepend-inner-icon="$accountOutline"
              class="mb-1"
            />
            <v-text-field
              v-model="form.phoneNumber"
              :label="labels.phoneNumber"
              :rules="[validation.isPhone]"
              prepend-inner-icon="$phoneOutline"
              class="mb-1"
            />
            <v-text-field
              :model-value="authEmail ?? ''"
              :label="labels.email"
              disabled
              hint="Email comes from your sign-in account"
              persistent-hint
              prepend-inner-icon="$emailOutline"
              class="mb-1"
            />
            <v-textarea
              v-model="form.address"
              :label="labels.address"
              prepend-inner-icon="$mapMarkerOutline"
              rows="3"
            />
            <v-text-field
              v-model="form.maxPeople"
              type="number"
              :label="labels.maxPeople"
              :rules="[validation.isMaxPeople]"
              prepend-inner-icon="$accountMultipleOutline"
            />
          </v-form>
        </v-card-text>
        <v-card-text v-else class="pa-6">
          <div class="profile-fields">
            <div
              v-for="field in profileFields"
              :key="field.icon"
              class="profile-field"
            >
              <v-icon size="20" color="primary" class="profile-field-icon">{{
                field.icon
              }}</v-icon>
              <div>
                <div class="profile-field-label">{{ field.label }}</div>
                <div class="profile-field-value">
                  <template v-if="field.isAddress && profile.address">
                    <a
                      style="white-space: pre-wrap"
                      target="_blank"
                      rel="noopener noreferrer"
                      :href="`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(removeNewLines(profile.address))}`"
                      class="address-link"
                      >{{ profile.address }}</a
                    >
                  </template>
                  <template v-else>{{ field.value || 'Not set' }}</template>
                </div>
              </div>
            </div>
          </div>

          <template v-if="canInstall || notificationsSupported">
            <v-divider class="my-4" />
            <div class="section-label mb-3">App</div>
            <div class="app-actions">
              <v-btn
                v-if="canInstall"
                color="primary"
                variant="text"
                prepend-icon="$cellphoneArrowDown"
                @click="installApp"
              >
                Install app
              </v-btn>

              <v-btn
                v-if="notificationsSupported && permission === 'default'"
                color="primary"
                variant="text"
                :loading="enabling"
                prepend-icon="$bellOutline"
                @click="enableNotifications"
              >
                Enable notifications
              </v-btn>
              <div v-else-if="notificationsEnabled" class="app-status">
                <v-icon color="success" size="20">$bellRingOutline</v-icon>
                <span>Notifications on</span>
                <v-btn
                  variant="text"
                  size="small"
                  color="error"
                  @click="disableNotifications"
                >
                  Turn off
                </v-btn>
              </div>
              <div
                v-else-if="notificationsSupported && permission === 'denied'"
                class="app-status app-status--muted"
              >
                <v-icon size="20">$bellOutline</v-icon>
                <span
                  >Notifications blocked — enable them in your browser
                  settings</span
                >
              </div>
            </div>
          </template>
        </v-card-text>
      </v-card>
      <Snackbar ref="snackbar" />
    </v-col>
  </v-row>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { ref as dbRef, onValue, update } from 'firebase/database'
import { parsePhoneNumber } from 'awesome-phonenumber'
import Snackbar from '~/components/Snackbar.vue'
import helpers from '~/helpers/helpers'
import type { FormInstance } from '~/helpers/types'

useHead({ title: 'Profile' })

type ProfileField = 'name' | 'phoneNumber' | 'address' | 'maxPeople'

const labels = {
  name: 'Name',
  phoneNumber: 'Phone number',
  email: 'Email',
  address: 'Address',
  maxPeople: 'Max people at residence',
}

const { canInstall, promptInstall } = useInstallPrompt()
const {
  permission,
  enabled: notificationsEnabled,
  enabling,
  supported: notificationsSupported,
  enable: enableNotificationsRequest,
  disable: disableNotificationsRequest,
} = useNotifications()

const userStore = useUserStore()
const nuxtApp = useNuxtApp()
const db = nuxtApp.$db
const snackbar = ref<InstanceType<typeof Snackbar> | null>(null)
const profileForm = ref<FormInstance | null>(null)
const editable = ref(false)

const uid = userStore.user!.uid
// name is public; the rest is owner-only. The email comes from the auth
// account and isn't edited here
const paths: Record<ProfileField, string> = {
  name: `profiles/${uid}/name`,
  phoneNumber: `users/${uid}/phoneNumber`,
  address: `users/${uid}/address`,
  maxPeople: `users/${uid}/maxPeople`,
}
const fields = Object.keys(paths) as ProfileField[]
const blank = (): Record<ProfileField, string> => ({
  name: '',
  phoneNumber: '',
  address: '',
  maxPeople: '',
})
// The profile as stored, kept live
const profile = reactive(blank())
// Until every field has arrived there is nothing to edit: saving the form any
// earlier would replace the real values with blanks
const awaited = ref(new Set(fields))
const loading = computed(() => awaited.value.size > 0)

// What the user is typing, and what it was when they started
const form = reactive(blank())
const original = blank()

const profileFields = computed(() => [
  { icon: '$account', label: labels.name, value: profile.name },
  { icon: '$phone', label: labels.phoneNumber, value: profile.phoneNumber },
  { icon: '$email', label: labels.email, value: authEmail.value ?? '' },
  {
    icon: '$mapMarker',
    label: labels.address,
    value: profile.address,
    isAddress: true,
  },
  {
    icon: '$accountMultipleCheck',
    label: labels.maxPeople,
    value: profile.maxPeople,
  },
])

// the rules bind email/queryableEmail to the verified auth token, so the
// field is read-only and writes always use the auth account's email
const authEmail = computed(() => userStore.user?.email ?? null)

const validation = {
  isRequired: (v: string) => !!v || 'Required',
  isPhone: (v: string) =>
    !v ||
    parsePhoneNumber(v, { regionCode: 'US' }).valid ||
    'Invalid phone number',
  isMaxPeople: (v: number | string) =>
    v == null ||
    v === '' ||
    (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1000) ||
    'Must be a whole number between 0 and 1000',
}

function showError(err: unknown) {
  snackbar.value?.showSnackbarWithMessage(
    helpers.handleError(err).message,
    true
  )
}

let unsubscribes: (() => void)[] = []

onMounted(() => {
  unsubscribes = fields.map((field) =>
    onValue(
      dbRef(db, paths[field]),
      (snapshot) => {
        profile[field] = String(snapshot.val() ?? '')
        awaited.value.delete(field)
      },
      showError
    )
  )
})

onUnmounted(() => {
  for (const unsubscribe of unsubscribes) unsubscribe()
})

function startEditing() {
  Object.assign(original, profile)
  Object.assign(form, profile)
  editable.value = true
}

function removeNewLines(str: string): string {
  return str.replace(/\n/g, ' ')
}

// Only what the user changed, so that a save can't undo an edit made on
// another device meanwhile. Empty fields are deleted.
function profileChanges() {
  const changed = (field: ProfileField) => form[field] !== original[field]
  const changes: Record<string, string | number | null> = {}
  if (changed('name')) {
    changes[paths.name] = form.name
    changes[`profiles/${uid}/queryableName`] = form.name.toLowerCase()
  }
  if (changed('phoneNumber')) {
    const national =
      parsePhoneNumber(form.phoneNumber, { regionCode: 'US' }).number
        ?.national ?? null
    changes[paths.phoneNumber] = national
    changes[`profiles/${uid}/queryablePhone`] =
      national?.replace(/\D/g, '') ?? null
  }
  if (changed('address')) changes[paths.address] = form.address || null
  if (changed('maxPeople'))
    changes[paths.maxPeople] = form.maxPeople ? Number(form.maxPeople) : null
  return changes
}

async function updateProfile() {
  try {
    const result = await profileForm.value?.validate()
    if (!result?.valid) return
    await update(dbRef(db), profileChanges())
    editable.value = false
  } catch (err) {
    showError(err)
  }
}

async function installApp() {
  const outcome = await promptInstall()
  if (outcome === 'accepted') {
    snackbar.value?.showSnackbarWithMessage('App installed', false)
  }
}

async function enableNotifications() {
  try {
    const ok = await enableNotificationsRequest()
    snackbar.value?.showSnackbarWithMessage(
      ok ? 'Notifications enabled' : 'Notifications permission was not granted',
      !ok
    )
  } catch (err) {
    showError(err)
  }
}

async function disableNotifications() {
  try {
    const ok = await disableNotificationsRequest()
    snackbar.value?.showSnackbarWithMessage(
      ok
        ? 'Notifications turned off'
        : "Couldn't turn off notifications — try again",
      !ok
    )
  } catch (err) {
    showError(err)
  }
}
</script>

<style scoped>
.profile-fields {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.profile-field {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.profile-field-icon {
  margin-top: 2px;
  opacity: 0.9;
}
.profile-field-label {
  font-family: 'Fraunces', Georgia, serif;
  font-size: 0.8rem;
  color: #c8860a;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  font-weight: 600;
  margin-bottom: 4px;
}
.profile-field-value {
  font-family: 'Lora', Georgia, serif;
  font-size: 1rem;
  color: rgba(240, 223, 196, 0.92);
}
.app-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.app-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: 'Lora', Georgia, serif;
  font-size: 0.95rem;
  color: rgba(240, 223, 196, 0.92);
}
.app-status--muted {
  color: rgba(240, 223, 196, 0.7);
}
.address-link {
  color: rgba(200, 134, 10, 0.85);
  text-decoration: underline;
  transition: color 0.2s ease;
}
.address-link:hover {
  color: #c8860a;
  text-decoration: underline;
}
</style>
