# VIP Dashboard — Setup & After-Session Workflow

This replaces the per-client Notion doc with a real login-gated page: each
client gets their own link + their own password, and behind that login sits
their goal, today's session recap, the replay link, next session info, a
roadmap, and a checklist of trainings/resources to watch. No Notion account
needed on their end, and no one without the password can see it.

It's built on **Netlify Functions** — small serverless backend code that
runs on the same Netlify site you're already deployed on. There's no
separate server or database to host.

## One-time setup (before the first real client)

1. In Netlify: **Site configuration → Environment variables**, add
   `VIP_SESSION_SECRET` with a long random value (e.g. run
   `openssl rand -hex 32` locally and paste the output). This is the key
   used to sign login sessions — without it, logins will fail with a
   server error. Redeploy after adding it.
2. That's it — everything else is per-client.

## How it works

- `netlify/functions/clients.json` — maps each client's slug to their
  **hashed** password. Passwords are never stored in plain text.
- `netlify/functions/data/<slug>.json` — that client's dashboard content
  (goal, today's recap, next session, roadmap, checklist). This file *is*
  the Notion-doc replacement — editing it changes what the client sees.
- `netlify/functions/vip-login.js` — checks a submitted password against
  `clients.json` and, if it matches, sets a signed, `HttpOnly` session
  cookie good for 30 days, scoped to that one client's slug.
- `netlify/functions/vip-data.js` — serves a client's dashboard JSON, but
  only if their session cookie is valid for that slug.
- `netlify/functions/vip-logout.js` — clears the session cookie.
- `public/vip/login.html` and `public/vip/dashboard.html` — the pages the
  client actually sees. Login page asks for a password; dashboard page
  fetches the data from `vip-data` and renders it (redirecting back to
  login if the session isn't valid).

Both `clients.json` and everything in `netlify/functions/data/` live
**outside** the published static site (`public/`), so they're never
reachable by URL directly — only through the authenticated function.

## Adding a new client

1. Pick a slug (lowercase, hyphens only, e.g. `jane-doe`) and a password
   for them.
2. Generate the password hash — from the repo root, run:
   ```
   node -e "console.log(require('./netlify/functions/_shared/auth.js').hashPassword('THEIR-PASSWORD'))"
   ```
   Copy the printed value.
3. Add an entry to `netlify/functions/clients.json`:
   ```json
   "jane-doe": { "name": "Jane Doe", "passwordHash": "<paste the hash here>" }
   ```
4. Create `netlify/functions/data/jane-doe.json` with their initial
   dashboard content — copy the shape from the existing
   `netlify/functions/data/jane-doe.json` example (goal, today, nextSession,
   roadmap, checklist).
5. Commit and push.
6. Their link is:
   `https://<your-netlify-site>/vip/login.html?client=jane-doe`
   Send the **link** and the **password** through two different channels
   (e.g. link by email, password by text) so one leaked message doesn't
   hand over both.

## After every session (the transcript workflow)

This is the loop the dashboard is built around:

1. Grab the session transcript (and the replay link, if separate).
2. Open this project in Claude Code and say something like:
   > "Here's today's transcript with Jane. Can you update her VIP dashboard
   > (`netlify/functions/data/jane-doe.json`) with today's session info?"
   Paste the transcript in the same message.
3. Claude updates that client's JSON file:
   - Moves the previously-`current` roadmap phase to `done` if it wrapped,
     and promotes the next phase to `current` (adding new phases if the
     session surfaced new work).
   - Rewrites `today.date` / `today.summary`, and sets `today.replayLink`.
   - Updates `nextSession` with the date/prep note/scheduling link discussed.
   - Replaces `checklist` with the trainings/resources assigned this
     session (carrying forward anything still unwatched if it's still
     relevant).
4. Review the diff, then ask Claude to commit and push.
5. The client's link and password don't change — they'll just see the
   updated roadmap next time they log in.

## Changing a client's password

Repeat step 2 above with their new password, then overwrite the
`passwordHash` value in `clients.json` for that client. Push. Their old
password stops working immediately (existing logged-in sessions stay valid
until they expire or log out).

## Security notes

- Passwords are hashed with `scrypt` (never stored in plain text) and
  compared with a timing-safe check.
- Session cookies are `HttpOnly`, `Secure`, `SameSite=Lax`, last 30 days,
  and are only valid for the one client slug they were issued for — a
  session for `jane-doe` can't be used to read `john-smith`'s dashboard.
- This is a solid gate against casual/curious visitors and link-sharing,
  not an enterprise auth system — there's no lockout after repeated wrong
  passwords, no 2FA, no audit log. If a dashboard will hold something you
  wouldn't want exposed even to a determined attacker, treat that as a
  bigger project.
