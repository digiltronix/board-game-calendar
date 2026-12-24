# Board Game Calendar — CLAUDE.md

A Nuxt 4 / Vue 3 SPA that helps groups schedule board game nights around specific games. Deployed as a static site to GitHub Pages, backed by Firebase Realtime Database.

## Keeping this file up to date

When you change a convention documented here — a colour token, a component pattern, a CSS class, an accessibility rule, a Firebase path, a command — update the relevant section of this file in the same commit. If you add a new reusable pattern (composable, layout class, data model field), document it here.

## Commands

```bash
yarn dev          # dev server on :3005
yarn lint         # ESLint (must pass before commit)
yarn test         # Vitest (must pass before commit)
yarn test:rules   # security-rules tests against the RTDB emulator (needs Java)
yarn generate     # production static build → dist/
yarn postinstall  # nuxi prepare — regenerates .nuxt/ types (run after yarn install)
```

To manage packages in the `functions` workspace, use `yarn workspace functions add <package>` (note: singular `workspace`, not `workspaces`).

Pre-commit hooks run `yarn lint` via husky + lint-staged. Commits must follow Conventional Commits (`feat:`, `fix:`, `chore:`, etc.).

### Screenshots

`yarn screenshot /<route> --mobile` (or `--desktop`, `--full-page`). Saves to `screenshots/` (git-ignored). No Firebase credentials needed — dev server starts with all Firebase mocked, fake user `screenshot-uid-1` "Alex Johnson". The mocks in `helpers/screenshot/` keep the fixture in memory and apply writes to it; the page tests share them. Fixture data: `scripts/fixtures/default.json` (mirrors RTDB path structure); pass `--fixture path/to/custom.json` for overrides. After any `.vue` change, take a mobile screenshot before committing — most layout bugs hide on desktop.

## Stack

Nuxt 4.4 + Vue 3.5 + Vuetify 4.1 (MD3, dark theme) + Pinia 3 + Firebase RTDB (not Firestore) + TypeScript strict. ESLint 10 flat config via `@nuxt/eslint` + Prettier. Vitest 4 + `@nuxt/test-utils` (jsdom). Icons are tree-shaken MDI SVGs — see the **Icons** section under Design Conventions before touching any `v-icon`.

## Architecture

### Pages → Firebase paths

| Page                 | Route             | Firebase reads/writes                                                                                                                                             |
| -------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signin.vue`         | `/signin`         | auth; writes initial `profiles/{uid}` (+ `users/{uid}/phoneNumber` if present)                                                                                    |
| `profile.vue`        | `/profile`        | `users/{uid}` (private fields), `profiles/{uid}` (public fields); email shown from auth                                                                           |
| `gamecollection.vue` | `/gamecollection` | `users/{uid}/collection/{pushId}`                                                                                                                                 |
| `friends.vue`        | `/friends`        | `profiles/` (search + display), `users/{uid}/friends`, `friendRequests/{uid}`, `blocked/{uid}` (decline writes)                                                   |
| `calendar.vue`       | `/calendar`       | `userGatherings/{uid}` (own index), `gatherings/{id}` (one listener per entry; splits hosting/invited/past client-side), `profiles/{uid}/name`                         |
| `gatherings/new.vue` | `/gatherings/new` | `gatherings/{pushId}` (create; `?id=` edits in place, writing only the form's own fields and the guests added or removed) then `userGatherings/*` index sync, `users/{uid}` (own prefill incl. address + `savedLocations` read/write), `users/{friendId}/collection` (each friend's, so the Games select can also offer their games — mutual-friends rule), `profiles/{uid}/name` (friend/guest names) |
| `index.vue`          | `/`               | none                                                                                                                                                              |
| `privacy.vue`        | `/privacy`        | none — static privacy policy (public, no auth)                                                                                                                    |
| `terms.vue`          | `/terms`          | none — static terms of service (public, no auth)                                                                                                                  |
| `data-deletion.vue`  | `/data-deletion`  | `dataDeletionRequests/{code}` — data-deletion info (public, no auth) + the result of a `?code` request                                                                      |

`/privacy`, `/terms` and `/data-deletion` are public: they're whitelisted alongside `index`/`signin` in `middleware/auth.global.ts`, and linked from the footer (`/privacy`, `/terms`) / the privacy policy (`/data-deletion`).

Nuxt keeps a page mounted when only the query changes. A page that shows something else for another query needs `definePageMeta({ key: (route) => route.fullPath })`, as `gatherings/new.vue` (`?id=`) and `gamecollection.vue` (`?uid=`) have.

### Privacy / cookie consent

Analytics is **opt-in** — `plugins/01-firebase.client.ts` does not load `firebase/analytics` until consent is `'granted'` (stored in `localStorage` under `bgc-cookie-consent` via `useCookieConsent.ts`). App Check/reCAPTCHA and Auth are strictly-necessary and always on. Update `pages/privacy.vue` when changing what data is collected.

### Data deletion (Facebook + manual)

`facebookDataDeletion` Cloud Function (HTTP) verifies the Facebook `signed_request` HMAC, then calls `deleteUserData(uid)` — a multi-path RTDB update removing all user subtrees (friend links, guest entries, requests, blocks, hosted gatherings) — then deletes the auth account. Returns `{ url, confirmation_code }` pointing at `/data-deletion?code=…`, which shows the outcome recorded in `dataDeletionRequests/{code}` (`completedAt` or `failedAt`; readable only with the code). `deleteUserData` is also the right place for a future in-app "delete my account" button. One-time setup: `firebase functions:secrets:set FACEBOOK_APP_SECRET`, then set the function URL in the Facebook app dashboard.

### Key files

- `plugins/firebase.ts` — exports `db`, `auth`, `logEvent`, `log` (Firebase 12 modular SDK)
- `plugins/fireauth.client.ts` — one-shot `onAuthStateChanged` to hydrate Pinia before navigation
- `stores/user.ts` — Pinia store; `{ user: User | null }`; actions: `setUser`, `signOut`
- `middleware/auth.global.ts` — redirects unauthenticated → `/signin?redirect={fullPath}`, and signed-in visitors to `/signin` on to that redirect. Read `?redirect` only through `redirectTarget()` in `helpers/redirect.ts` (internal paths only, open-redirect-guarded)
- `helpers/types.ts` — shared TS types incl. `FormInstance` for Vuetify 4 form refs
- `helpers/gatherings.ts` — `splitGatherings` (upcoming hosting/invited + a `past` section; a gathering turns past once `datetime` + the 3-hour play window elapses, see `isPast`), state/response color+icon maps, `formatDatetime`, `buildGameItems` (merges the host's own collection with friends' collections into the gathering form's Games select — friend-only games get the friend's name as the list item's `subtitle`; games the host also owns have no subtitle)
- `helpers/collection.ts` — `filterAndSortCollection` + `collectionGenres`; pure + unit-tested; returns ordered `CollectionEntry[]`
- `helpers/locations.ts` — saved gathering addresses: `addressToLocation` (multi-line profile address → single-line location), `savedLocationPlan` (save/dedupe/evict decision for `users/{uid}/savedLocations`), `MAX_SAVED_LOCATIONS`; pure + unit-tested
- `helpers/profile.ts` — `nameFields()` (a name with its search fields), `nationalPhone()` + `digitsOf()` (a phone number as stored and as searched)
- `helpers/calendar.ts` — `googleCalendarUrl()`, `buildIcs()` (3-hour VEVENT; `LOCATION` from the gathering's `location`, `notes` folded into the description), `downloadIcs()`, `toCalendarEventInput()`. Cloud Functions duplicate this — keep both in sync.
- `database.rules.json` — Firebase Realtime DB security rules (deployed by `cd.yml`)

### Components

- `BGCLogo.vue` — animated brass **meeple** SVG logo (bob + glow), used in the navigation drawer header. The meeple is also the favicon (`public/favicon.svg` + `.png`: brass meeple on a felt-green tile).
- `BGCLogoIcon.vue` — static inline meeple icon; accepts `size` (height in px, default 24) and `color` (fill hex, default `#C8860A`). Width is auto at 0.8× height (4:5 aspect ratio). Use anywhere a small static meeple is needed (app bar, signin header). The meeple SVG path is shared with `BGCLogo.vue` — keep them in sync.
- `GameSearch.vue` — BGG API search + add-to-collection; hits `https://boardgamegeek.com/xmlapi2/`
- `Snackbar.vue` — toast notification wrapper; uses `defineExpose` for parent `ref` access
- `CookieConsent.vue` / `InstallBanner.vue` — fixed dismissible bottom banners rendered from `layouts/default.vue`; see Privacy/cookie consent and PWA & push notifications below for their respective composables

### Composables

Pages own routing/layout, composables own data/logic (`composables/`, auto-imported):

- `useBggSearch.ts` — BGG search-as-you-type for a `v-autocomplete`; used for rating a game, and by:
- `useBoardGameSearch.ts` — adds the details list of `GameSearch.vue`
- `useFriendSearch.ts` — debounced friend search over the queryable\* indexes, annotates friendship status
- `useFriendActions.ts` — send/accept/decline friend requests, unfriend (multi-path updates)
- `useAuthSignIn.ts` — OAuth/email sign-in, signup, password reset; writes the initial profile (the provider's name only when none is saved)
- `useMyGatherings.ts` — live list of the user's gatherings via their `userGatherings` index; `loading` clears only once every listed gathering has answered, so a missing one really is missing
- `useGatheringDisplay.ts` — guest/host display-name resolution for the calendar; `guestEntries` lists guests and unanswered email invites together
- `useServiceWorker.ts` — registers `public/firebase-messaging-sw.js` (module-scoped, shared registration); see PWA & push notifications below
- `useInstallPrompt.ts` — captures `beforeinstallprompt` (Android/Chrome only), exposes `canInstall`/`showBanner`/`promptInstall()`
- `useNotifications.ts` — notification permission + FCM token lifecycle: `permission`, `enabled` (permission granted **and** this device registered — these can diverge, see the file), `canEnable`, `enable()`, `disable()`

### Layout

`layouts/default.vue` — sidebar nav (`v-navigation-drawer`) + app bar. Nav items are conditionally shown based on `userStore.user` auth state. Uses `<slot />` for page content.

### Auth flow

`fireauth.client.ts` does a one-shot `onAuthStateChanged` on boot to hydrate the store, then unsubscribes. Sign-in handlers call `userStore.setUser(user)` manually before `router.push()` since the listener is already gone. `signOut` calls `firebaseSignOut(auth)` then sets `userStore.user = null`.

## Data Model

### Implemented and in use

```ts
// profiles/{uid} — public, search-visible; readable by any authenticated user
{
  name: string
  queryableName: string // lowercase(name), rule-enforced, indexed for friend search
  queryableLastName?: string // last word of queryableName, if it has several; rule-enforced, indexed for friend search
  queryableEmail: string // lowercase auth email; rules only accept it from a *verified* token (written at sign-in), indexed for friend search
  queryablePhone: string // digits-only phone number, indexed for friend search
}

// users/{uid} — private; owner-only read/write
{
  phoneNumber: string
  address: string
  maxPeople: number
}
// the account email is not stored; the UI reads it from Firebase Auth

// users/{uid}/savedLocations/{pushId}: string — owner-only history of
// addresses previously used on gatherings (≤200 chars each; capped at
// MAX_SAVED_LOCATIONS=5 client-side, oldest evicted). Written best-effort
// after a gathering save; skips the host's own address and duplicates.
// Surfaced as quick-fill chips ("My address" + past addresses) under the
// Location field on the gathering form — logic in helpers/locations.ts

// users/{uid}/fcmTokens/{token}: number — owner-only; keyed by the FCM
// registration token itself (re-registering the same device overwrites its
// own entry rather than accumulating duplicates), value is the epoch-ms
// write time. Written by useNotifications.ts when the user enables push
// notifications on /profile; read by the Cloud Functions push helper
// (sendPushToUser in functions/src/index.ts) and pruned there when FCM
// reports a token as no-longer-registered. See PWA & push notifications below.

// users/{uid}/collection/{pushId} — owner-writable; readable by the owner and
// their *mutual* friends (rule-enforced), which backs the friend-collection
// view at /gamecollection?uid={friendId}
type Game = {
  id: string // BoardGameGeek game ID
  name: string
  thumbnail: string
  minplayers?: string // …maxplayers, minplaytime, maxplaytime, yearpublished — BGG strings
  categories?: string[] // BGG `boardgamecategory` values (genres); drives the collection genre-filter chips. RTDB array (numeric-keyed); each entry validated as string ≤60 chars. Absent when BGG lists none.
  publicNote?: string
}

// users/{uid}/gameOpinions/{gameId} — owner-only (ratings and private notes are
// NOT visible to friends); keyed by BGG game id so opinions survive collection
// removal ("Also rated" section)
type GameOpinion = {
  name: string // denormalized for display
  rating?: number // 0–5
  privateNote?: string
}

// users/{uid}/friends/{friendId}: true — mutual; written to both sides on accept

// friendRequests/{toUid}/{fromUid}: 'pending' — top-level so the rules can enforce authorship; removed on accept/decline

// blocked/{ownerUid}/{blockedUid}: true — top-level, owner-only read/write; written on decline; directional (blocks blockedUid → ownerUid requests only)

// gatherings/{pushId} — readable only by the host and invited guests
type Gathering = {
  state: GatheringState // 'pending' | 'confirmed' | 'canceled'
  datetime: string // ISO date
  timezone: string // IANA zone of the host at creation; used by email formatting
  initiator: string // uid; pinned to auth.uid at creation, immutable after
  host: string // uid; immutable after creation
  maxGuests: number
  location?: string | null // ≤200 chars; shown to guests, included in emails + calendar exports. Written as null (not omitted) when cleared so edit-in-place update() deletes it
  notes?: string | null // ≤500 chars; host notes for guests, same null-when-cleared convention
  guests?: Record<string, GuestResponse> // keyed by uid; 'invited' | 'accepted' | 'declined'; new invites require the guest to have friended the host
  games?: GatheringGame[] // { id, name } — denormalized from the host's collection
  emailInvites?: Record<string, string> // pushId → email address; non-user invitees
}

// userGatherings/{uid}/{gatheringId}: true — per-user calendar index, owner-only read;
// maintained by the host (written after the gathering, since rules validate entries
// against the existing gathering); a user can always delete their own entry

// emailInviteIndex/{sha256(email.toLowerCase())}/{gatheringId}: true — Cloud-Functions-only,
// no client .read/.write rule at all (see Firebase Security Rules below). Lets a guest whose
// verified sign-in email matches an emailInvites entry discover that gathering even without
// following the exact Accept/Decline link — see listMyEmailInvites. Written by
// onGatheringEmailInvite when a host adds an email invite, deleted by answerInvite when
// consumed, by onGatheringStateChange when it emails a cancellation to the address (which limits
// that to one per invite, so it needs no quota of its own), and by onGatheringEmailInviteRemoved
// when the emailInvites entry is removed any other way (host un-invites, gathering deleted, host
// account deleted)

// emailInviteRateLimit/{hostUid}: { windowStart: number, count: number } — Cloud-Functions-only,
// no client .read/.write rule at all (same reasoning as emailInviteIndex — a client that could
// read or reset its own counter could defeat it). Throttles how many email invites one account
// can send per hour (see nextEmailInviteRateLimitState, EMAIL_INVITE_RATE_LIMIT_* in
// functions); checked and incremented atomically inside onGatheringEmailInvite before it sends
// anything or writes to emailInviteIndex
```

## Firebase Security Rules

`database.rules.json` covers `profiles/`, `users/`, `friendRequests/`, `blocked/`, `gatherings/`, `userGatherings/`, `dataDeletionRequests/`, `emailInviteIndex/`, and `emailInviteRateLimit/` (deployed automatically by `cd.yml` on push to `main`; manual deploy: `firebase deploy --only database`). All nodes reject unknown keys via `"$other": { ".validate": false }` and bound types/lengths with field-level `.validate` rules.

- `profiles/{uid}` — the public/private profile split: only this node is readable by any authenticated user (required for friend search queries on `queryableName`/`queryableLastName`/`queryableEmail`/`queryablePhone`, all indexed via `.indexOn`); owner-only write. A _new_ `queryableEmail` must match `auth.token.email` **with `email_verified === true`** (so an unverified signup can't squat someone else's address; sign-in writes it once verified, and profile saves preserve the stored value); `name` and `queryableName` must agree (`queryableName === lowercase(name)`, enforced symmetrically so neither can drift), and `queryableLastName`, when there, must end `queryableName`, so write the three together with `nameFields()`; `queryablePhone` must be digits-only.
- `users/{uid}` — owner-only read **and** write for phone, address, maxPeople, `savedLocations` (past gathering addresses), `gameOpinions` (ratings + `privateNote`), `fcmTokens` (push registration tokens, see PWA & push notifications below), and the friends list — with one carve-out: `users/{uid}/collection` is additionally readable by *mutual* friends (both sides present in each other's friends lists), which backs the friend-collection view.
- `friendRequests/{toUid}/{fromUid}` — top-level so authorship is rule-enforced (a request nested under the recipient's own subtree was owner-forgeable). Only the sender can create (not overwrite) a `'pending'` entry, blocked senders can't; only the recipient can delete. Recipient reads their whole node; a sender can read only their own outgoing entry.
- `blocked/{ownerUid}/{blockedUid}` — owner-only read and write; value must be `true`.
- `users/{uid}/friends/{friendId}` — the owner can write their own list; additionally `friendId` may add themselves only while a pending request from `uid` exists at `friendRequests/{friendId}/{uid}` (the accept flow's mutual multi-path update), and may always delete themselves (mutual unfriend).
- `gatherings/{id}` — readable only by the host and invited guests (no list read at `gatherings/`; the calendar walks the user's `userGatherings` index instead); only the host can create/modify/delete a gathering; `host` must be the creator and is immutable, `initiator` is pinned to `auth.uid` at creation and immutable; guests can't write their own `guests/{uid}` response (`'invited' | 'accepted' | 'declined'`): the `answerInvite` Cloud Function saves it, because it has to count (see `maxGuests` below); the host can only seed `'invited'` — and only for users whose own friends list contains the host (mutual friendship, which the host cannot forge) — or preserve an existing response, or turn `'accepted'` back into `'invited'` (the edit form does, in the same write as a new date), never answer on a guest's behalf.
- `userGatherings/{uid}/{gatheringId}: true` — owner-only read. The host of the referenced gathering may write entries for themselves and actual participants (validated against the existing gathering, hence written _after_ the gathering itself — creation is the one non-atomic two-step flow; deletion is atomic because rules see the pre-delete state). Any user may delete their own entry (dangling-pointer cleanup; the calendar does this when an entry turns unreadable).
- `dataDeletionRequests/{code}` — the outcome of a Facebook deletion request, readable by anyone who has its random code (the status page is opened signed out); never listable, and written only by Cloud Functions.
- `emailInviteIndex/` — declared with `".read": false, ".write": false` and nothing else, so it's sealed to every client at every depth (this is on top of, not instead of, the root's own default deny — belt and suspenders, and self-documenting that the omission is deliberate rather than forgotten). Reads and writes happen exclusively through the Admin SDK inside `onGatheringEmailInvite`, `onGatheringEmailInviteRemoved`, `answerInvite`, and `listMyEmailInvites`. **This must never gain a `.read` or `.write` rule** — the index exists specifically so no client can enumerate "who's invited where" by email; see the security-rules test asserting this in `test/rules/database.rules.spec.ts`.
- `emailInviteRateLimit/` — same sealing as `emailInviteIndex`, same reason it must stay that way: a client able to read or write its own counter could inflate or reset it, defeating the throttle. Touched only by `tryConsumeEmailInviteQuota` inside `onGatheringEmailInvite`.

Accepted limitations (conscious product trade-offs, not open findings):

- **Search exposes what it searches**: name, verified lowercase email, and phone digits in `profiles/` are necessarily readable (and bulk-enumerable via range queries) by any signed-in user — client-side search on a static site cannot hide the indexed values. Mitigating this requires moving search behind a Cloud Function or dropping email/phone search.
- **Phone impersonation**: `queryablePhone` is format-validated but ownership can't be verified without phone auth.
- **`maxGuests` is enforced by `answerInvite`**, not by the rules, which can't count children: once that many guests have accepted (0 = no limit), it refuses further accepts, in a transaction. The host may invite more people than that, and lowering the number removes nobody. `calendar.vue` shows "Full" and disables Accept by `isFull()` in `helpers/gatherings.ts`, which the function has its own copy of.
- **Gathering creation is two writes** (gathering, then index): if the second fails, the gathering is invisible until the host re-saves it. RTDB multi-path rules validate against pre-write `root`, so the index can't reference a gathering created in the same batch.
- **`emailInviteIndex` widens delivery, not data**: a host entering any address already causes an invite email to be sent to it; the index additionally surfaces that same gathering (via `listMyEmailInvites`) in-app for whichever account's *verified* email matches, without that person clicking anything. No new information is exposed beyond what the email itself already contains — it's a second delivery path for an invite that was always going to reach that address, not a new way to see someone else's data.
- **`emailInviteIndex` isn't reference-counted**: it's keyed `(emailHash, gatheringId)`, a single boolean, even though `gatherings/{id}/emailInvites` could in principle hold more than one entry for the same address (e.g. two browser tabs concurrently editing and saving the same gathering — the client-side add/remove diffing in `gatherings/new.vue` already no-ops a same-session remove-then-re-add, so this needs genuine concurrent saves). Removing any one of the duplicate `emailInvites` entries deletes the shared index entry outright, which can make a still-valid invite briefly undiscoverable via `listMyEmailInvites` — though the original deep-link email for the surviving entry still works, since `answerInvite` searches `emailInvites` directly rather than going through the index. Narrow enough (and low-stakes enough — discovery, not data loss) not to warrant turning the index value into a ref-counted map.

## External API

BoardGameGeek XML API v2 — proxied via Firebase Cloud Functions (`bggSearch`, `bggThing`):

- Search: `https://boardgamegeek.com/xmlapi2/search?query=<term>&type=boardgame` (`&exact=1` for terms under 4 characters, which otherwise match thousands of names)
- Detail: `https://boardgamegeek.com/xmlapi2/thing?id=<id>`
- XML is parsed server-side in the functions using `xml2js`; the client receives JSON. `bggThing` also extracts `boardgamecategory` `<link>` values as `categories: string[]` (BGG's genre concept) via the `linkValues()` helper — these feed the collection genre-filter chips
- **Authorization is required.** Every request must include an `Authorization: Bearer <token>` header. Tokens are created at https://boardgamegeek.com/applications after registering an application (non-commercial license is free). The token is stored in Secret Manager as `BGG_API_KEY` and accessed via `defineSecret('BGG_API_KEY')` in the Cloud Functions. Requests must go to `boardgamegeek.com` (no `www.` prefix) or the token will not work.
- Subject to rate limits and occasional 202 "try again" responses
- Client calls via `httpsCallable` from `firebase/functions`; App Check enforced

## Email notifications & calendar export

Transactional emails are sent server-side from `functions/src/index.ts` via Resend (`RESEND_API_KEY` secret; `FROM_EMAIL`; `APP_URL = https://bgc.jasonsuttles.dev` — keep this current with the deployed domain, it backs every email link). Triggers: `onFriendRequest`, `onGatheringInvite`, `onGuestResponse` (guest accepts/declines → host is emailed; skips `invited` seeds, no-op rewrites, and canceled gatherings), `onGatheringStateChange` (confirmed → guests who accepted; canceled → also those who haven't answered, email invites included), `onGatheringMoved` (new date or place → guests who haven't declined, plus unanswered email invites within the host's quota), `onGatheringEmailInvite`. Invite and confirmation emails include the gathering's `location`/`notes` when set (`gatheringDetailsHtml`). `onGatheringEmailInviteRemoved` (no email — see below) mirrors `emailInvites` deletions into `emailInviteIndex`.

**Retry semantics** (2nd-gen event functions do **not** retry on error unless the trigger sets `retry: true`): the four single-recipient triggers (`onFriendRequest`, `onGatheringInvite`, `onGuestResponse`, `onGatheringEmailInvite`) set `retry: true` and throw only on *transient* Resend failures (429/5xx/network — `sendEmail` returns `'sent' | 'retry' | 'failed'`), so Eventarc redelivers with backoff; permanent rejections (unverified domain, invalid recipient) are logged and dropped. The multi-recipient `onGatheringStateChange` and `onGatheringMoved` never retry, and send through `notifyUsers`, where one recipient's failure can't stop the others — redelivery would re-send to guests who already got the email. With retry enabled, keep those handlers idempotent and never let a permanently-failing lookup (e.g. `getUser` on a deleted account) throw.

- **Calendar export in-app**: the calendar page renders an "Add to calendar" menu (Google Calendar / Apple·Outlook `.ics`) on every non-canceled hosting and invited card, via `helpers/calendar.ts`.
- **Calendar in emails**: invite + confirmation emails include an "Add to Google Calendar" link and attach a `.ics` invite (`sendEmail`'s optional `attachments: [{ filename, content }]`, content base64). Cancellation emails get neither.
- **RSVP from email**: the invite email has Accept/Decline buttons that deep-link to `/calendar?id={gatheringId}&respond=accepted|declined`. Once the user's gatherings have loaded, the calendar page answers the link (`answerLinkedInvite`) through `answerInvite`, like every other answer. It then strips the query. If the invite isn't for the signed-in account, the page says so and "Switch account" returns to the same link after a new sign-in. It does the same, with its own explanation, for an account whose email address isn't verified (usual after a Facebook sign-in): `answerInvite` refuses those with `permission-denied`, a code it uses for nothing else, and the page shows the function's own message for every other refusal. This relies on the `?redirect` sign-in flow above.
- **Email invite for non-users**: the gathering form has an "Email invites" section where the host can enter any email address (friend not required), capped at `MAX_EMAIL_INVITES` (20, matching `EMAIL_INVITE_RATE_LIMIT_MAX` below) per gathering so one big invite round can't by itself exceed the account-wide quota and get some invites silently dropped. Each address is stored in `gatherings/{id}/emailInvites/{pushId}`. `onGatheringEmailInvite` fires — checked against the sending host's quota first (see below), then writes a hashed lookup entry to `emailInviteIndex` (see below), and sends an invite email with RSVP deep-links. When the recipient signs in and follows the link, `calendar.vue` calls the `answerInvite` Cloud Function. For someone who isn't a guest yet, it verifies their email against `emailInvites`, writes `guests/{uid}`, then `userGatherings/{uid}` (as admin, so without the mutual-friendship rule), and removes the consumed email invite entry (and its `emailInviteIndex` entry).
- **Email invite rate limiting**: unlike inviting an existing friend, email invites need no prior relationship — the one path in the app that emails (and now surfaces a gathering to) someone who never agreed to anything, so it's the one path worth throttling. Enforced in `onGatheringEmailInvite` via `tryConsumeEmailInviteQuota`, since RTDB rules have no server-time primitive and can't express this declaratively. Over quota, the function silently returns (same as the existing invalid-email-format case) rather than rejecting the `emailInvites` write, so a host is never left thinking a save failed. The window/threshold values, the fixed-window-with-lazy-reset semantics, and the accepted retry/permanent-failure tradeoffs are documented where they live — `functions/src/emailInviteRateLimit.ts` and the comments on `tryConsumeEmailInviteQuota` in `functions/src/index.ts` — rather than re-derived here.
- **Finding an email invite without the exact link**: someone who signs up separately, loses the invite email, or follows the plain "View on your calendar" link instead of Accept/Decline would otherwise never see it — RTDB can't query "every gathering that invited my email" across the tree. `emailInviteIndex/{sha256(email)}/{gatheringId}: true` solves this: `onGatheringEmailInvite` writes an entry alongside sending the email, and `calendar.vue` calls the `listMyEmailInvites` Cloud Function once per load (after any deep-link RSVP has been applied, so an invite just accepted that way doesn't also show up here) to render a "Pending invites" section above Hosting/Invited. Accept/Decline there call the same `answerInvite` function — this only adds a way to *find* an invite, not a new way to accept one. The index carries no database rule of its own (Cloud-Functions-only; see Firebase Security Rules above) — `listMyEmailInvites` hashes the caller's own verified token email server-side and can only ever read that one bucket, caps the fan-out at `MAX_EMAIL_INVITES_PER_LOOKUP` (25 — nothing rule-enforces how many gatherings can index one address, so this bounds the read cost of a single call), treats each entry independently (one bad lookup can't blank out the others), and skips — and self-heals — any entry for a gathering where the caller is already a real guest through some other path, since surfacing it would let its Accept/Decline silently overwrite an existing response.

## PWA & push notifications

The app is installable on Android/Chrome and can send web push notifications via Firebase Cloud Messaging (FCM). Both features share one service worker.

- **`public/firebase-messaging-sw.js`** — registered at the origin root (scope covers the whole app) by `useServiceWorker.ts`, called unconditionally on boot from `plugins/04-service-worker.client.ts` (not gated on cookie consent — a controlling service worker is one of Chrome's install-prompt criteria, so this needs to run before the visitor opts into anything). It does double duty: `self.addEventListener('install'/'activate', …)` plus a controlling SW is what makes the app installable, and `firebase.messaging().onBackgroundMessage(...)` handles push while the app isn't focused, showing a native notification whose click deep-links back into the app (`notificationclick` reads the `link` stashed on the notification's `data`). `public/` files aren't Vite-processed, so unlike the rest of the client, Firebase config here can't be build-templated — non-secret fields (`projectId`, `databaseURL`, `messagingSenderId`, …) are hardcoded in the file, and `apiKey`/`appId` travel as query params on the registration URL (`useServiceWorker.ts` builds it from `firebase.config.ts`), which is why they only ever appear once a client actually calls `register()`.
- **Install prompt (Android/Chrome only)**: `useInstallPrompt.ts` captures the `beforeinstallprompt` event (module-scoped state, listener attached at boot by `plugins/05-install-prompt.client.ts` since Chrome fires it once per qualifying page load rather than on demand — waiting until the user visits `/profile` would miss it). `pages/profile.vue` shows an "Install app" button in its "App" section when `canInstall` is true; there's no iOS equivalent (`beforeinstallprompt` is Chromium-only), so the button simply never appears there. `components/InstallBanner.vue` additionally surfaces this proactively as a dismissible bottom banner (mirroring `CookieConsent.vue`'s style, rendered from `layouts/default.vue`) so users don't have to already know to look in Profile — "Not now" persists via `bgc-install-banner-dismissed` in localStorage (`bannerDismissed`/`dismissBanner` in the composable) and doesn't affect the profile page's own button, which stays available regardless. The banner defers to the cookie-consent banner (`cookieConsentAnswered` from `useCookieConsent`) so the two fixed bottom banners never stack on a first-time visit; it appears the moment the visitor answers cookies, if `beforeinstallprompt` already fired. It's also gated to viewports under `960px` (a `matchMedia` check, same split the game-item list uses for its own mobile/desktop switch) — desktop Chrome/Edge already show a native install icon in the address bar, so the banner would just be redundant nagging there; the Profile button still works on desktop regardless.
- **Push notifications**: `useNotifications.ts` handles the client side — `enable()` requests `Notification` permission, gets an FCM token (`getToken`, needing the `FCM_VAPID_KEY` public runtime config — set from a Firebase web push certificate; see `.env.example` and `cd.yml`), and writes it to `users/{uid}/fcmTokens/{token}` (rule: owner read/write, value must be a positive number — the write timestamp). `disable()` deletes that token; browser permission itself can't be revoked programmatically, so the status is whether *this device's* token is on file (`registered`), not permission alone. `canEnable` is what offers the button again after "Turn off". Foreground messages (a tab is visible) don't go through the service worker's `onBackgroundMessage`; `onMessage` in this composable shows them with the registration's `showNotification()`. Never use `new Notification()`: it throws on Android.
- **Sending pushes**: `functions/src/index.ts`'s `sendPushToUser(uid, { title, body, link })` reads `users/{uid}/fcmTokens`, fans it out via `getMessaging().sendEachForMulticast` as a **data-only** message (with a `notification` payload, Firebase would display it by itself and the service worker a second time), and deletes any token FCM reports as no-longer-registered. It's called from the same triggers that send email (`onFriendRequest`, `onGatheringInvite`, `onGuestResponse`, and through `notifyUsers` `onGatheringStateChange` and `onGatheringMoved`) but is a best-effort companion, not part of the email retry logic above — every call site wraps it in `.catch(console.error)` so a push failure never throws and never affects the email `retry: true` semantics. `onGatheringEmailInvite` does not send a push (the recipient may not have an account, hence no `fcmTokens` to read).
- **Icons**: `public/icons/icon-{192,512}.png` and `icon-maskable-512.png`, rendered from the same meeple mark as `favicon.svg`, referenced from `public/manifest.webmanifest`. Regenerate by re-rasterizing the SVG (e.g. a headless-Chromium screenshot at the target size) if the mark ever changes — there's no build step that does this automatically.

## Test Setup

Unit tests live in `test/*.spec.ts`, and those that run a Cloud Function in `functions/test/`; page tests in `test/pages/`; security-rules tests in `test/rules/` run via `yarn test:rules` against the RTDB emulator (`vitest.rules.config.ts`). `yarn test` runs the first two as separate Vitest projects (`vitest.config.ts`).

**Page tests** open the whole app (router, middleware, plugins, Vuetify) with `openApp(route, { data, callables, signedIn, latency })` from `test/pages/app.ts`, act through the UI, and assert with `eventually(…)` on what the user sees and what was saved (`savedAt(path)`). They run in `@nuxt/test-utils`' `nuxt` environment on the same in-memory Firebase as `yarn screenshot` (`helpers/screenshot/`), so there is one fake to maintain: extend it there instead of mocking `firebase/*` per test. It does not apply security rules; `test/rules/` covers those.

## Design Conventions

The app uses a consistent **"Evening Game Table"** design system: a deep green felt play surface lit by a warm overhead lamp, framed in walnut wood, with brass-gold accents and wooden-token chips. The aesthetic is modern post-morphism — soft realistic shadows and honest warm light, restrained texture, no HUD/skeuomorphic chrome. All new UI must follow these conventions.

### Color palette (defined in `nuxt.config.ts` → `vuetifyOptions.theme.themes.dark.colors`)

| Token | Hex | Use |
|-------|-----|-----|
| `background` | `#0E1A12` | App background (deep felt green — the table surface). Also the `theme-color` meta + the initial paint colour (the "default load colour"). |
| `surface` | `#20140A` | Cards (walnut cardstock), drawers. Distinct from the green felt by hue, not just luminance. |
| `surface-variant` | `#2A1A0B` | Nested surfaces, avatars |
| `primary` | `#C8860A` | Amber gold — CTAs, active states, icons. ~5.9:1 on card. |
| `on-primary` | `#100A04` | Text/icons on primary-coloured backgrounds. |
| `secondary` | `#4A7A44` | Muted green — secondary actions. |
| `accent` | `#C0A870` | Sand/tan — external links, edit/navigation actions on dark surfaces (~7.8:1). |
| `success` | `#55B855` | Confirm, accept, save actions. ~7.2:1 on card. |
| `error` | `#E05252` | Destructive actions (delete, cancel, decline). ~4.7:1 on card. |
| `warning` | `#D4A820` | Pending / invited states (chips). |
| `info` | `#5B8FAB` | Informational states. |
| `on-surface` / `on-background` / `on-surface-variant` | `#E8D4A8` | Body text on dark backgrounds (warm parchment). ~12.4:1 on card, ~11.5:1 on `surface-variant`. `on-surface-variant` must stay set explicitly — Vuetify's auto-generated default for it resolves to near-black, which is illegible on this dark palette (e.g. `VBtn color="surface-variant" variant="flat"` in `CookieConsent.vue`/`InstallBanner.vue`). |

**Semantic color rules:**
- Destructive action → `color="error"`. One that can't be undone and reaches other people asks first, in a `v-dialog activator="parent"` inside its button (see Cancel in `calendar.vue`)
- Confirm / accept / save → `color="success"`
- Primary CTA → `color="primary"` on buttons with filled/elevated variant
- External links, secondary navigation → `color="accent"` on text/icon buttons
- Pending / invited state chips → `color="warning"`
- **Never** substitute a darker custom colour for `success` or `error` — contrast will fail

### Typography

- Headings / display: **Fraunces** (serif, variable font, `opsz` axis) via `$heading-font-family` in `variables.scss`.
- Body: **Lora** (serif) via `$body-font-family`. Also used on **chips/status tokens** so small tokens stay readable.
- Body text color: `#E8D4A8` (Vuetify `on-surface`)
- Page title: `.page-title` → `1.4rem / 700`, Fraunces, `letter-spacing: 0.01em`, rendered as `<h1>` (not `<span>`)
- Section label: `.section-label` → `0.82rem / 600`, Fraunces, uppercase, `letter-spacing: 0.1em`, `#c8860a` (full opacity); auto-prefixed with a small amber diamond "scoring marker" via `::before` (flex row)
- Empty state title: `.empty-title` → `1.25rem / 600`, Fraunces
- Empty state description: `.empty-desc` → `0.95rem`, Lora, `rgba(240,223,196,0.80)`
- All buttons: `text-transform: none`, `font-family: Fraunces`, `letter-spacing: 0.01em` (global override in `global.scss`)
- Chips: `font-family: Lora`, `0.78rem / 600`, `letter-spacing: 0.01em` (global override in `global.scss`) — deliberately the body serif. **Keep tracking minimal.**

### UI copy (capitalization)

All UI labels use **sentence case** — capitalize only the first word: buttons ("Add game", "Create gathering", "Sign in"), nav items, menu items, page titles (`.page-title` h1 and `useHead({ title })`), section labels, field labels/placeholders, and status text. This is the Material Design / Vuetify default.

- **Exceptions — keep their own casing:** proper nouns ("Board Game Calendar", "BGC", "Google Calendar", "Apple / Outlook", "BoardGameGeek"/"BGG"), game names, people's names.

### Spacing & shape

- **Border radius root**: `10px` (set in `variables.scss`); buttons & fields `10px` (global override in `global.scss`); cards `xl` (Vuetify default `24px`)
- **Card padding**: `pa-6` (24 px) for `v-card-text` content; `16px 20px` for `page-card-title` headers
- **List item gap**: `mb-2` between items
- **Section gap**: `mb-3` after section labels, `my-4` for dividers between sections

### Cardstock card style (automatic via `global.scss`)

`v-card` elements are walnut cardstock (`#241808`) with a hairline brass border, soft shadow, and linen-weave texture — all via `global.scss`. The app bar, nav drawer, and footer are opaque walnut. Do not override card backgrounds inline and do not add `backdrop-filter` or corner-bracket ornaments.

### Collection browse (genre filter)

`gamecollection.vue` is the reference pattern: text filter + sort `v-select` toolbar, `v-chip-group multiple` for genre facets (`color="info"`; use the group — not hand-rolled `aria-pressed` — for correct keyboard nav), "Showing N of M" count, then a **virtualized list** (`v-virtual-scroll`, no `height`/`max-height` — never a plain `v-list`). Leaving height unset is deliberate: `v-virtual-scroll` falls back to virtualizing against the nearest scrolling ancestor, which is the document itself here, so the page has exactly one scrollbar instead of a nested one (a fixed `max-height` created a second, inner scrollbar — a past bug). Genres beyond `GENRE_CHIP_LIMIT` (12) collapse behind a "+N more" toggle. Do not add per-row entry animations on virtualized rows — they replay on every scroll recycle. Filter/sort lives in `helpers/collection.ts`; returns an **ordered array**, not a keyed object.

Each row (`.game-item`, shared by the collection list and the "Also rated" list) stacks name/chips → rating → meta text → actions vertically on mobile, but at `md` and up (`min-width: 960px`) becomes a single flex row — name/chips (`.game-item-info`, `flex: 1 1 260px`) grow, rating/meta stay fixed-width, actions (`.game-item-actions`) get `margin-left: auto` to pin to the row's end, and the note textarea (`.game-item-note`) forces a new line with `flex: 1 1 100%` when expanded. This is the reference pattern for any other dense list that looks stacked-and-empty on wide viewports — target `.v-list-item__content` (which wraps a `v-list-item`'s whole default slot) with `display: flex; flex-wrap: wrap` behind the same media query.

### Vuetify component defaults (set in `nuxt.config.ts`)

| Component | Default |
|-----------|---------|
| `VBtn` | `rounded="lg"`, `variant="elevated"` |
| `VCard` | `rounded="xl"` |
| `VTextField` | `variant="outlined"`, `density="comfortable"` |
| `VTextarea` | `variant="outlined"`, `density="comfortable"` |
| `VAutocomplete` | `variant="outlined"`, `density="comfortable"` |

Override these per-instance only when there's a clear reason (e.g., `variant="text"` for icon action buttons in list items).

### Reusable CSS classes (`assets/global.scss`)

| Class | Apply to | Purpose |
|-------|----------|---------|
| `page-card-title` | `v-card-title` | Responsive flex header: title + actions in one row at desktop, actions wrap below on narrow viewports |
| `page-header-actions` | `div` inside `page-card-title` | Right-aligns actions via `margin-left: auto`; wraps naturally on `xs` |
| `event-actions` | `div` at bottom of event card | `flex-wrap` row for action buttons, separated from metadata |
| `page-title` | `span` inside card header | Page-level heading size |
| `section-label` | `div` before a list section | Uppercase subdued section heading with a leading amber diamond marker |
| `empty-state` / `empty-title` / `empty-desc` | Empty state container | Centered empty state layout |

### Page structure pattern

Every authenticated page: `v-row justify="center"` → `v-col cols="12" sm="11" md="9" lg="6"` (lg="7" for wider) → `v-card` → `v-card-title class="page-card-title"` (icon + `h1.page-title` + `.page-header-actions`) → `v-divider` → `v-card-text` with loading/content split → `<Snackbar ref="snackbar" />` after the card. See any existing page for the exact structure. End loading only when the data or an error arrives, never on a timer: a page that gives up early shows, and can save, blanks as if they were real.

### Event / gathering card pattern

`.event-item pa-4 mb-3`: first row is chip + datetime only (never mix actions into the metadata row); action buttons go in a separate `.event-actions` div at the bottom. See `calendar.vue` for the canonical example.

### Icons

Icons are **tree-shaken MDI SVGs** (`@mdi/js` + Vuetify's `mdi-svg` icon set) — the app does **not** ship the MDI icon font, so `mdi-*` font-class names render nothing.

- Reference icons as **`$aliasName`** (e.g. `<v-icon>$clockOutline</v-icon>`, `prepend-inner-icon="$magnify"`), including in TS maps that return icon names (see `responseIcon` in `helpers/gatherings.ts`).
- **Adding a new icon**: register it in `vuetify.icons.ts` first — one line, camelCase alias key → the `@mdi/js` export name as a string (e.g. `mapMarkerOutline: 'mdiMapMarkerOutline'`). vuetify-nuxt-module generates the import at build time, so only registered icons ship in the bundle (~0.4 KB each vs ~460 KB for the full font).
- An unregistered or typo'd alias renders **blank with no build error** — after adding icons, check the page with `yarn screenshot`.
- Vuetify's internal defaults ($menu, chip close, select arrows, rating stars…) come from `vuetify/iconsets/mdi-svg` automatically; don't register those.
- Don't add `@mdi/font` back (it's the whole 7,400-icon font) and don't hotlink icon CDNs.

### Icon-only action buttons

Any button without visible text **must** have `aria-label` and `title` attributes.

### Empty states

Use `.empty-state` / `.empty-title` / `.empty-desc` classes with a large `color="primary"` icon at `opacity: 0.3`, a title, a one-sentence description, and a primary CTA button.

### Notifications

Use `<Snackbar ref="snackbar" />` (placed after the `v-card`, inside `v-col`). Call `snackbar.value?.showSnackbarWithMessage(message, isError)`.

### Responsive / mobile

All pages target mobile-first (xs < 600px, sm 600–960px, md 960–1280px, lg/xl 1280px+). **`v-list-item-title` clipping**: Vuetify 4 clips titles to one line — when a list item has a prepend avatar and multiple append buttons the title truncates on mobile. Fix with scoped `:deep(.v-list-item-title) { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.35; }`.

### Accessibility

Targets WCAG 2.1 AA. Rules for all new UI:
- Page titles: `<h1 class="page-title">` — not `<span>`. CSS resets browser h1 defaults.
- Skip link: `layouts/default.vue` has a `.skip-link` targeting `#main-content`. Do not remove.
- Loading: every `<v-progress-linear indeterminate>` needs `aria-label` describing what loads.
- Notifications: `<Snackbar>` has `role="alert"` on its `<v-snackbar>`. Do not remove.
- Avatars: initials are decorative — add `aria-hidden="true"` to `v-avatar`.
- Links: must have `text-decoration: underline` in default state (not colour alone).
- Motion: `global.scss` has `prefers-reduced-motion: reduce` collapsing all durations. Don't bypass with inline styles.

#### Contrast quick-reference

Ratios below are measured against the walnut card surface `#20140A` (where body text sits), verified with a WCAG script.

| Use case | Colour | CR on card |
|---|---|---|
| Primary buttons, icons | `#C8860A` | ~5.9:1 ✓ |
| Success text/tonal | `#55B855` | ~7.2:1 ✓ |
| Error text/tonal | `#E05252` | ~4.7:1 ✓ |
| Accent text/tonal | `#C0A870` | ~7.8:1 ✓ |
| Warning text/tonal | `#D4A820` | ~8.1:1 ✓ |
| Info text/tonal | `#5B8FAB` | ~5.1:1 ✓ |
| Body text | `#E8D4A8` | ~12.4:1 ✓ |
| Button label on primary | `#100A04` on `#C8860A` | ~6.4:1 ✓ |
| Button label on surface-variant | `#E8D4A8` on `#2A1A0B` | ~11.5:1 ✓ |
| Section labels | `#c8860a` at `0.8rem` | ~5.9:1 ✓ |

Inactive rating stars use `rgba(200,134,10,0.7)` (~3.5:1) — clears the 3:1 WCAG 1.4.11 threshold for UI components against the card. **Do not drop below 0.7**; `0.55` fails on the lighter walnut surface.

Friend/request avatar initials are dark (`#231708`) on the brass/sand (`primary`/`accent`) token avatars (~5.8:1); on a `surface-variant` avatar use the `.avatar-initial--on-dark` modifier (parchment text) instead.

## Pull Requests

When writing PR descriptions (e.g. via `mcp__github__create_pull_request`), pass the `body` string as a plain JSON string — **never** wrap it in a shell heredoc like `$(cat <<'EOF' ... EOF)`. The GitHub MCP tool receives the value directly as a JSON parameter; heredoc syntax will be passed literally as the PR body text rather than being interpolated. Similarly, do **not** use `\n` escape sequences in the body string — use actual line breaks in the JSON string value instead.

## Deployment

GitHub Actions (`.github/workflows/cd.yml`) runs `yarn generate` and deploys `dist/` to GitHub Pages once `ci.yml` has passed on `main` (`workflow_run`, so a red CI run ships nothing), then deploys the database rules and Cloud Functions (`firebase deploy --only database` / `--only functions`) authenticated with the `FIREBASE_SERVICE_ACCOUNT_3AE94` key (the `github-action-…` SA). Firebase credentials are injected as GitHub secrets. The `ci.yml` workflow runs `yarn lint`, `yarn typecheck`, `yarn test`, `yarn workspace functions run build` and `yarn generate` on push to `main` and on PRs. It also has a `rules` job that runs `yarn test:rules` (RTDB emulator + `actions/setup-java`, Temurin 21) — these tests need Java and an emulator, so the job is gated behind a `changes` job (`dorny/paths-filter`, pinned to a commit SHA) and only runs when `database.rules.json`, `test/rules/**`, `vitest.rules.config.ts`, or `firebase.json` changed. The path filter lives in a job rather than a workflow-level `paths:` trigger because GitHub's native `paths:` filter can't gate an individual job; keep the SHA pin when bumping the action.

### Cloud Functions service accounts (important)

The functions pin a scoped runtime SA in `setGlobalOptions`: `serviceAccount: 'firebase-adminsdk-fbsvc@…'`. This is deliberate, for **least privilege** — if `serviceAccount` is unset, functions run as the project's default compute SA (`<projectNumber>-compute@…`), which carries the broad `roles/editor`. The scoped SA already has the RTDB read + Firebase Auth access the functions need.

The 2nd-gen RTDB→Eventarc triggers (`onFriendRequest`, `onGatheringInvite`, `onGatheringStateChange`) run as that SA, which **must hold `roles/eventarc.eventReceiver`** or deploys fail trigger validation with `Permission 'eventarc.events.receiveEvent' denied`. This is a one-time, persistent grant (CD never touches IAM):

```bash
gcloud projects add-iam-policy-binding board-game-calendar-3ae94 \
  --member="serviceAccount:firebase-adminsdk-fbsvc@board-game-calendar-3ae94.iam.gserviceaccount.com" \
  --role="roles/eventarc.eventReceiver"
```

Secret access (`BGG_API_KEY`, `RESEND_API_KEY`, `FACEBOOK_APP_SECRET`) is auto-granted to the runtime SA at deploy time; this works in CD because the `github-action-…` deployer SA has `secretmanager.admin` and project-level `iam.serviceAccountUser` (so it can grant secrets and `actAs` the runtime SA). **Each secret must exist in Secret Manager before a deploy that references it** — a function declaring `secrets: [FACEBOOK_APP_SECRET]` fails to deploy if `FACEBOOK_APP_SECRET` is unset, so run `firebase functions:secrets:set FACEBOOK_APP_SECRET` before merging the data-deletion function. Each trigger also pins `instance: 'board-game-calendar-3ae94-default-rtdb'` so the RTDB instance is unambiguous.

### Cloud Functions dependencies — no lockfile, pin exact (important)

`functions/` is a Yarn Berry workspace member, so `yarn.lock` at the repo root manages it for local/CI installs (Berry doesn't emit a standalone per-workspace lockfile). On deploy, Firebase uploads **only** the `functions/` dir, and Google's buildpack installs runtime deps from `functions/package.json`. The buildpack chooses the package manager by lockfile: a `package-lock.json` triggers strict `npm ci` (fails if it drifts from `package.json`), while **no lockfile** falls back to a forgiving `npm install`. A committed npm `package-lock.json` inside this yarn repo was the source of recurring deploy failures — **do not add one back** (nor a `functions/yarn.lock`). Instead, **pin runtime deps to exact versions** (no `^`/`~`) in `functions/package.json` for reproducible cloud installs; Dependabot bumps them. Don't add a `yarn` field under `functions.engines` — the cloud build uses npm there, not yarn.

The buildpack's `npm install` enforces **peer deps strictly** (unlike Yarn Berry, which only warns): `firebase-admin` must stay within `firebase-functions`' peer range (`^11.10 || ^12 || ^13` as of firebase-functions 7.2.5) or every function's cloud build fails with `ERESOLVE` — CI won't catch it. `dependabot.yml` ignores firebase-admin major bumps for this reason; drop that ignore when firebase-functions accepts admin 14.

### Cloud Functions deploy health — merged ≠ deployed (important)

CI (`ci.yml`) builds the functions but never deploys them; only the **last** step of `cd.yml` does. So a merged PR's functions can silently lag `main` for days while the site and DB rules (deployed earlier in the same job) stay current — at one point every functions deploy failed for 4 days and three stacked causes had to be peeled off one at a time. Lessons:

- **When a server-side feature misbehaves in production, check the latest `cd.yml` run on `main` first** — before debugging code. If the functions step is red, the code you're reading may have never shipped. Deploy-blocking failures also mask each other: fixing one surfaces the next, so after any deploy fix, watch the next run all the way to green.
- **A failed v2 function _create_ poisons its name.** If the first deploy of a new function dies mid-create (e.g. a container build failure), GCP keeps a half-created record with no Eventarc trigger and classifies it as an *HTTPS* function; every later deploy of that name then fails with "Changing from an HTTPS function to a background triggered function is not allowed", and GCF never converts trigger types in place. Remedy: deploy under a **new export name** (the deploy `--force` flag then deletes the orphan once a deploy succeeds) or manually `firebase functions:delete <name> --force` and keep the name. Retired poisoned names — do **not** reuse: `onEmailInviteCreated`, `onEmailInviteAdded` (the email-invite trigger is now `onGatheringEmailInvite`).
- `cd.yml` deploys functions with `--force`: functions removed from (or renamed in) the source are **deleted from production** on the next green deploy. That's intended gitops behavior — but it means removing an export is a production deletion, not a no-op.
