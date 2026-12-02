# OpenTalk white-label integration (notes + inspection tooling)

Goal: connect **Trust Meet** ("conviya" internally) to **OpenTalk** (`https://opentalk.club`, `/video/`)
so that Trust Meet can use **OpenTalk's backend and users** under a **partnership / white-label** arrangement.

Status: **not connected yet.** This document records what was verified, what is unknown, the constraints,
and the exact seams in this repo to wire up once OpenTalk provides official partner details.

---

## 1. The inspection script

`scripts/opentalk_browser.py` is a completed, hardened version of the Python + Playwright snippet you provided.

```sh
pip install playwright
python -m playwright install chromium

# logged-in account (your answer to the embedded question), headful, manual login/consent
python scripts/opentalk_browser.py --mode account

# no-signup guest session
python scripts/opentalk_browser.py --mode guest

# reuse a persistent profile so your login persists; never commit this directory
python scripts/opentalk_browser.py --mode account --user-data-dir .local/opentalk-profile
```

It opens `https://opentalk.club/video/` in real Chromium, lets **you** complete Cloudflare / 18+ /
login steps manually, then scans `localStorage` + `sessionStorage` for values matching
`^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$` (your original `JWT_PATTERN`, unchanged),
keeping `inspect_storage(page)`. Your original snippet was truncated at
`browser = p.chromium.launch(headless=False,`; this version completes it with `headless=args.headless`,
`page = ...`, `page.goto(URL)`, a manual-login pause, the scan, and `browser.close()`.

### Hardening vs. the pasted version

- **No full credential dump.** It never prints token values. Output = source, key, length, `is_jwt`, and
  *unverified* JWT metadata: `segments`, `alg`, `typ`, `claim_names`, `has_subject`, and only non-sensitive
  claims (`iss`, `aud`, `exp`, `iat`, `nbf`, `scope`, `typ`). It never prints `sub`, `email`, `name`, etc.
- **No persistence / no exfiltration.** Writes nothing to disk; sends nothing anywhere. `user-data-dir`
  is opt-in and is *your* browser profile, never committed (`.local/` is gitignored).
- **Read-only.** It does not click, type, submit, consent, navigate, or replay tokens.
- **Token-scrubbing** on any free-text preview.
- **Your own authorized session only.**

### Answering the embedded question

> *Do you want the JWT generated when opening the website as a guest, or the JWT associated with a logged-in
> account? The implementation depends on how OpenTalk authenticates users.*

Given your reply — **"use it's backend and users"** in a **partnership / white-label** setup — you want the
**JWT associated with a logged-in account** (`--mode account`), not a guest token. A guest JWT (OpenTalk
advertises "no account or download needed to chat") is a separate, anonymous session and cannot represent a
real OpenTalk *user*. But see §3: a JWT read from `localStorage` is not the same as **official** issuance,
and it should not be replayed against OpenTalk's backend without written authorization.

---

## 2. What I verified in this environment (honest status)

- **This repo (Trust Meet):** read `services/api`, `apps/web`, `packages/contracts`, `docs`, `compose.yaml`.
  Findings in §4. No existing OpenTalk integration; "OpenTalk" appears only as a competitor on marketing pages
  (`apps/web/app/vs/opentalk`, `apps/web/lib/compare.ts`, `alternatives`).
- **OpenTalk public site:** fetched `https://opentalk.club/` (reachable) and its Terms at
  `https://opentalk.club/web-terms.html` (quoted in §3). It advertises free browser random video/voice/text
  chat, **no account or registration required**, optional Premium, an Android app, 18+.
- **Could NOT verify OpenTalk's backend from here.** `https://opentalk.club/video/` returns **403** and serves
  a **Cloudflare "Just a moment…"** Turnstile challenge; no storage keys, no WebSocket, no API calls are
  observable in automated Chromium (headless *and* headful). The official auth API / SDK, WebRTC backend
  (LiveKit / Jitsi / Janus / proprietary), JWT signing (HMAC vs RSA + JWKS), issuer/audience, and
  server-to-server endpoints are **not determinable from this sandbox** and are **not** assumed.
- **No code is wired to OpenTalk yet**, because the contract is unverified. I have not built a fake adapter
  or invented response shapes. The safe next step is §5.

---

## 3. Hard constraints (read before building)

1. **OpenTalk Terms of Service** (`https://opentalk.club/web-terms.html`, last updated Nov 15 2026):
   - **18+ only.** Affirmative consent required; access denied without agreeing; minors prohibited.
   - **No sharing of personal information** (names, phone, address, email, social handles, financial details…),
     your own or others'. (Trust Meet must not pipe personal data into OpenTalk.)
   - **Prohibited conduct §4: "Use automated bots, scripts, or tools to access or disrupt the service."**
     ← `scripts/opentalk_browser.py` is exactly such a script. It is acceptable only for **read-only
     inspection of your own authorized session**; **replaying harvested JWTs against OpenTalk's backend, or
     automating access at scale, would violate the ToS**. The embedded snippet itself says this.
   - **IP §7:** you may not copy/reproduce/distribute any part of the Site without **prior written permission**.
   - **Partnership/white-label:** you say you have one ("we are doing partnership and taking white label").
     **Verify in writing** that it explicitly authorizes programmatic access, token use, reuse of OpenTalk's
     backend, and white-labeling — and supersedes §4/§7. Capture that confirmation before shipping.
   - **Cloudflare bot protection** on `/video/` reinforces that automated access is not a supported interface.
2. **JWTs are bearer credentials.** Anyone holding one may impersonate the session. Never log, commit, or
   persist them; prefer short TTLs; prefer **server-to-server** issuance over browser-storage scraping.
3. **Official API/SDK preferred.** The embedded snippet says so. Build on documented partner endpoints.
4. **Trust Meet's own trust & safety still applies.** Trust Meet enforces its own **18+ eligibility**, blocking,
   reporting, moderation, rate limits, room-bound grants and audit. Connecting OpenTalk must not bypass these
   (see `docs/TRUST_AND_SAFETY.md`, `docs/SECURITY.md`, `docs/PRODUCTION_READINESS.md`). Trust Meet already
   rejects conversation enablement in production without approved age assurance + enforceable media revocation.
5. **OpenTalk's own 18+ + prohibited-conduct + moderation rules** still bind any white-labeled deployment;
   shared responsibility needs to be defined in the partnership.

---

## 3a. Required UX (your ask: "on random meeting" + online count)

- **Random meeting.** Trust Meet's random meeting is **Random Connect** at **`/connect`** (`apps/web/components/connect.tsx`):
  Redis-backed matchmaking `/matchmaking/search` + `/matchmaking/cancel`, mode video/audio/text, mutual accept before
  camera/mic, Next/Space skip, block/report. The home page `/` (`Discovery`) routes into it. (OpenTalk's equivalent is
  `/video/`.) Whether to make `/` itself render Random Connect vs. keep the current `/` homepage → `/connect` is a
  product choice; no app code change is required for the `/connect` random-meeting screen itself.
- **Online-user count.** Already shown: `apps/web/lib/presence.tsx` `OnlineBadge` in the global topbar
  (`shell.tsx`) **and on the random meeting screen**, plus the home hero; `useOnline()` reads `GET /presence`
  **every second**, heartbeat `POST /presence` ~every 15s; `services/api/conviya/presence.py` counts distinct
  visitor IDs active in last 45s in Redis (not padded/simulated); contract `online`. **Added:** `<OnlineBadge/>`
  on the random-meeting `WelcomePanel`. On a white-label OpenTalk connection, swap `/presence` for OpenTalk's
  official online-count endpoint (e.g. its `5k online` figure) **if** the partnership exposes it; keep it
  server-aggregated, not scraped. Presence across your Trust Meet tenant and OpenTalk are separate counts unless
  OpenTalk provides a shared count.

---

## 4. How this repo is built today (integration seams)

Media provider is already **pluggable**. `services/api/conviya/config.py`:
`media_provider: Literal["livekit", "realtimekit"]`. Two providers exist:

- **LiveKit (default).** `services/api/conviya/conversations.py`:
  `configured_media_grant(...)` → `issue_media_grant(name, user, mode, expires_at, display_name)`, which mints a
  short-TTL **LiveKit `AccessToken`** (`api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)`, `VideoGrants`
  room-bound, `can_publish`/`can_subscribe`/`can_publish_data`, `can_publish_sources`, TTL `min(30s, remaining)`)
  and returns **`{ url, token, provider: "livekit" }`**, pointing at `LIVEKIT_WS_URL`. Used by **both**
  `/conversations/{id}/media` (`conversations.py`) and `/rooms/{id}/media` (`rooms.py`).
  **Room-bound media revocation + cleanup** already exist (`revoke_participant`, `delete_room`, `close_media`,
  maintenance sweep `services/api/conviya/maintenance.py`).
- **RealtimeKit (Cloudflare).** `services/api/conviya/realtimekit.py`, returns `{ provider: "realtimekit", token }`.

Frontend contract `packages/contracts/index.ts` `media` union already accepts any of these; the call component
`apps/web/components/call.tsx` connects with **`livekit-client`** for `provider === "livekit"`
(`instance.connect(url, token)`) or Cloudflare RealtimeKit for `provider === "realtimekit"`. **If OpenTalk's
backend exposes a LiveKit-compatible endpoint + grant, no frontend change is needed** — only configuration.

LiveKit settings (`config.py`): `LIVEKIT_API_URL`, `LIVEKIT_WS_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
Rooms are named `conviya-<conversation-id>` / `rooms.media_room(id)`; identity = Trust Meet user id.

**Users / identity.** `services/api/conviya/identity.py`: own password sign-in (argon2), **HttpOnly
SameSite=Strict cookie** backed by server-side `LoginSession`, `current_user` dependency, `User` table,
registration + password reset. `services/api/conviya/eligibility.py`: **18+ `require_eligible`** gate for calls.
Production `config.py` refuses conversations without `public_conversations` + approved age assurance.

---

## 5. Concrete white-label wiring plan (two independent axes)

### Axis 1 — Media / video backend ("use its backend")

**Path A — OpenTalk is (or exposes) LiveKit.** If official white-label partnership hands you an OpenTalk
**LiveKit project** (LiveKit Cloud or self-hosted LiveKit), connecting is **configuration**, no new code:

```sh
MEDIA_PROVIDER=livekit
LIVEKIT_API_URL=<opentalk livekit api url>      # https://<host>
LIVEKIT_WS_URL=<opentalk livekit ws url>        # wss://<host>
LIVEKIT_API_KEY=<opentalk-provided key>         # server-side only; never expose
LIVEKIT_API_SECRET=<opentalk-provided secret>   # server-side only; never expose
```

Trust Meet keeps minting room-scoped tokens itself; **no OpenTalk browser JWT is needed for media.**
Caveats to resolve with OpenTalk + recheck in `config.py::enforce_launch_gates`:
- **Production gate** currently requires `LIVEKIT_WS_URL` `wss://*.livekit.cloud`, `LIVEKIT_API_URL ==
  https://<host>`, `len(LIVEKIT_API_SECRET) >= 32`, non-`devkey`, for `public_conversations`. A self-hosted
  OpenTalk LiveKit would need a deliberate, reviewed change to that check. **Not changed here** (security).
- Confirm room-naming, identity, revocation (`remove_participant` / `delete_room`), and whether OpenTalk
  expects *it* (not Trust Meet) to mint grants.

**Path B — OpenTalk has its own media backend (not LiveKit-compatible).** Then `call.tsx` needs a new provider
and the backend a new `configured_media_grant` branch. **Blocked on official OpenTalk API docs**; intentionally
not implemented with guessed schemas. The seam to extend is `configured_media_grant(...)` +
`packages/contracts` `media` + `call.tsx`. Prefer a **server-to-server** call to OpenTalk's token endpoint with
a server-side key; **not** forwarding a browser-scraped JWT.

### Axis 2 — Users / identity ("use its users")

Two honest options; **choose after confirming OpenTalk's official SSO/JWT contract**:

- **SSO / token exchange (preferred).** Accept an **OpenTalk-issued JWT** on a Trust Meet auth endpoint;
  verify signature (shared secret or RSA + OpenTalk JWKS), `iss`, `aud`, `exp`, `nbf`, revocation; map
  OpenTalk `sub` → Trust Meet `User` (provision on first login); issue a normal Trust Meet session cookie.
  **Never trust an unverified token.** OpenTalk user identity then feeds `current_user` + `require_eligible`.
- **Shared account / token passthrough (weaker).** Reuse the harvested `localStorage` JWT. **Not recommended**;
  conflicts with §3 and can't be verified. **Not implemented.**

Either way, **keep Trust Meet's 18+ eligibility + safety on top**; do not let OpenTalk users bypass Trust Meet's
moderation/blocking/reporting.

---

## 6. What is needed to finish (ask OpenTalk / your partnership contact)

1. **Written confirmation** the partnership authorizes programmatic access, token reuse, backend reuse, and
   white-labeling, explicitly overriding ToS §4/§7, incl. Cloudflare.
2. **Official partner API / SDK** or white-label docs; sandbox + keys. **No scraping.**
3. **Auth contract:** how users are provisioned/SSO'd; JWT `iss`/`aud`; signing + **JWKS** or shared secret;
   TTL; **revocation**; **logged-in vs guest**; **18+** handling; what `sub` means.
4. **Media contract:** WebRTC stack; token endpoint; key/secret; ws/api URLs; **room naming**; grant scopes;
   **revocation** + **room deletion**; text data channel; moderation webhooks.
5. **Data processing / sharing**: what may be sent to OpenTalk; privacy/moderation responsibilities.

---

## 7. Safety checklist for any implementation

- [ ] Written partnership scope + ToS override; 18+ preserved on both sides.
- [ ] No scraping; official server-to-server API; no browser JWT replay.
- [ ] Secrets (`LIVEKIT_API_SECRET`, OpenTalk keys, JWKS-trusted keys) server-side only; **not** in repo, logs,
      or client; `.env*` gitignored. (Existing `.env` already holds real local/prod credentials — do not touch
      or print.)
- [ ] Verify JWT signature + `iss`/`aud`/`exp`; short TTLs; revocation; no PII leakage to OpenTalk.
- [ ] Keep Trust Meet 18+ eligibility, blocking, reporting, moderation, audit, rate limits.
- [ ] Keep media revocation + room cleanup on end/block/suspend (`revoke_participant` / `close_media`).
- [ ] Leave inspection output redacted; never commit captured tokens or browser profiles.
- [ ] Don't claim connection until verified end-to-end with a real authorized session + official docs.
