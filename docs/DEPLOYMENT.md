# Deploy Trust Meet on Vercel

The repository root defines one Vercel project with two HTTP services and a background daemon. Import the entire repository and leave **Root Directory** at the repository root.

- `web` serves all public paths, including the same-origin `/api/*` routes. Its server-side handler forwards approved API paths, session cookies and the browser origin.
- `api` is the internal FastAPI service. `web` calls it through Vercel's `TRUST_MEET_API_URL` binding. Vercel injects the URL at runtime.
- `maintenance` runs one worker in Mumbai (`bom1`) for expired calls, room closure and media-token revocation. It uses PostgreSQL, Redis and the configured media provider directly, with no public route. On start it also applies Alembic migrations to head (a Postgres advisory lock serializes overlapping restarts; at head it is a sub-second no-op), so the schema tracks the code automatically on every deploy. Set `TRUST_MEET_SKIP_MIGRATE=1` to disable this if you apply migrations another way.
- The hosted `api` does not depend on that daemon. Before its first request, each API instance applies pending migrations (same advisory lock), and incoming requests run one maintenance pass at most every 4 seconds across all instances, setting the same heartbeat. So calls, rooms and Expert Sessions keep working if the daemon stops, for example when the Hobby plan's monthly daemon quota (420 GB-hours) runs out. The daemon is still worth running when you can, because it keeps sweeping when there is no traffic.

[Vercel Services](https://vercel.com/docs/services) · [Service bindings](https://vercel.com/docs/services/bindings) · [Vercel Daemons](https://vercel.com/docs/daemons)

## Providers and migration

1. Provision TLS-enabled PostgreSQL and Redis near the deployment. Use a managed PostgreSQL pooler sized for serverless traffic and a dedicated RealtimeKit app or LiveKit Cloud project. Use separate resources for staging and production.
2. Configure the deployment variables in [the hosted environment example](../.env.hosted.example). Set `WEB_ORIGIN` to the exact public HTTPS domain without a trailing slash. Generate one high-entropy secret and use it for both `WEB_PROXY_SECRET` and `TRUST_MEET_WEB_PROXY_SECRET`. Scope each secret to the services that consume it if your project supports per-service variables. The worker uses the same production flags, database, Redis and provider configuration for expiry and revocation. Avoid setting `TRUST_MEET_API_URL` manually.
3. For password recovery, set `RESEND_API_KEY` to a key with sending access and `SMTP_SENDER` to an address on a verified sending domain. Existing Resend SMTP configurations can supply the same API key through `SMTP_PASSWORD` when `SMTP_HOST=smtp.resend.com` and `SMTP_USERNAME=resend`.
4. Migrations apply automatically: each new API instance brings the schema to head before serving its first request, and the daemon does the same when it starts. A new column on an existing table therefore no longer needs a manual migration first. Before a destructive change (dropping or renaming a column), ship code that no longer uses it, then drop it in a later deploy. To apply by hand, run `python -m alembic -c services/api/alembic.ini upgrade head` with the target environment exported. Avoid reusing the LAN database because it contains local test identities and media records.
5. Start with the three `ENABLE_*` conversation flags off. Public calls require a working media provider, a `rediss://` URL, and a PostgreSQL URL that uses `sslmode=verify-full`. Sign-in uses email and password. Users enter their date of birth on the account page to complete the self-reported 18+ check. Once the production settings are ready and staging checks pass, set `PUBLIC_CONVERSATIONS`, `ENABLE_CONVERSATIONS`, `ENABLE_MATCHMAKING` and `ENABLE_PRIVATE_ROOMS` to `true` together and redeploy.

[Resend SMTP](https://resend.com/changelog/smtp-service) · [LiveKit Cloud connection setup](https://docs.livekit.io/intro/basics/connect/) · [Upstash Redis TCP setup](https://upstash.com/docs/redis/troubleshooting/no_auth)

## Cloudflare RealtimeKit

1. Create an account at [Cloudflare](https://dash.cloudflare.com/sign-up) and create a RealtimeKit app in the dashboard. Use a separate app for staging. Copy the Cloudflare account ID and the RealtimeKit app ID. Create a custom API token with the account-level **Realtime Admin** permission scoped to that account. See the [RealtimeKit quickstart](https://developers.cloudflare.com/realtime/realtimekit/quickstart/).
2. In the RealtimeKit app, create `trust_meet_video` (video and audio), `trust_meet_audio` (voice and no camera), and `trust_meet_text` (no camera or microphone). Enable automatic admission in Cloudflare so Trust Meet's own admission rules apply. Use participant presets without moderation, screen sharing, recording, transcription, or connected-meeting privileges. See [RealtimeKit presets](https://developers.cloudflare.com/realtime/realtimekit/concepts/preset/).
3. Set `MEDIA_PROVIDER=realtimekit`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_REALTIMEKIT_APP_ID`, and `CLOUDFLARE_API_TOKEN` on the API and maintenance worker. Keep the token server-side. If the preset names differ, update the three `REALTIMEKIT_*_PRESET` variables in the hosted example. Apply migration `0006` before activating RealtimeKit.
4. Disable new calls and drain old media sessions before changing media provider or RealtimeKit app ID. Keep the previous media credentials available until all sessions have closed.
5. Check `/api/ready` for `"media":"ready"`, which confirms that the API token can list all three configured presets. On staging, verify video, voice and text using two browsers on different networks. Test host mute, removal, closing, blocks, suspension, and replay of original and refreshed participant tokens. Verify the worker retries provider errors, and check the Cloudflare dashboard for usage and unexpected sessions before enabling public traffic.

## Local Services test

Start the database, Redis, test mail and LiveKit dependencies, apply migrations, and run `npx vercel dev --local` from the repository root with development settings. Verify that `/api/auth/options` and `/api/ready` respond through the frontend. Use normal localhost development settings in `.env`. Vercel's production binding and provider credentials belong in the hosted environment.

## Validate before opening real traffic

Use a separate staging project with its own production deployment to test the daemon. Test with the three feature flags enabled on staging.

- Register and sign in with a password. Submit a date of birth and confirm that only accounts with a passing 18+ result can join. Check that the submitted date does not appear in storage or logs. Test password recovery separately if mail is configured.
- On two real devices and separate networks, test audio and camera permission denial, Random Connect video, text, Next, private room approval, mute, reporting, removal and close.
- Test replay of initial and refreshed media tokens after an end, block, removal, closure and suspension. Verify the daemon stays healthy, retries failed removals and drains the queue. Enable hosting-layer abuse controls and alerts before public traffic.
- Staff report review and escalation, and rehearse suspension, media-provider outage recovery, backups and rollback.

Use an authorized operator environment with the target credentials for reports and account suspension.

```sh
python -m conviya.moderation_ops reports
python -m conviya.moderation_ops suspend --email tester@example.com --reviewer operator-id
```

The admin portal and moderation queue are not part of the website or the deployed API. They run in the operator console on an operator's own machine, with the target environment's credentials exported, from the repository root:

```sh
PYTHONPATH=services/api python -m conviya.console   # http://127.0.0.1:8100
```

The console listens on 127.0.0.1 only and accepts sign-ins only from staff accounts. Admins get analytics, system health (including the maintenance daemon heartbeat), accounts, communities, billing, the audit log, the report queue, and site controls that pause sign-ups, matching, posting or lounges, or show an announcement, within seconds and without a redeploy. Moderators get the report queue, account search and the decision log. Grant a role with `python -m conviya.moderation_ops grant --email you@example.com --reviewer operator-id --role admin` (or `--role moderator`).

For emergency shutdown, set `ENABLE_CONVERSATIONS`, `ENABLE_MATCHMAKING` and `ENABLE_PRIVATE_ROOMS` to false and redeploy the API and daemon together. Keep `PUBLIC_CONVERSATIONS=true` so the daemon continues provider revocation. Verify active media sessions stopped.

[LiveKit token refresh and revocation](https://docs.livekit.io/frontends/reference/tokens-grants/#token-lifecycle)
