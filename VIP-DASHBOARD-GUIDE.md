# VIP Dashboard — Setup & After-Session Workflow

This replaces the per-client Notion doc. Each client gets one static page
(hosted on the same Netlify site as everything else) with their goal,
today's session recap, replay link, next session, roadmap, and a checklist
of trainings/resources to watch — no Notion account needed on their end.

Live example: `/vip/example-jane-doe.html` (sample data, not a real client).

## How it's built

Every dashboard page is just HTML + CSS with one JavaScript object,
`dashboardData`, near the bottom of the file. That object is the entire
"document" — edit it, and everything on the page (roadmap steps, checklist,
dates, links) re-renders automatically. There's no database and no build
step; the file itself is the record.

Checklist items a client checks off are remembered in their browser
(`localStorage`), so if they revisit the link their progress is still there,
even though the underlying file hasn't changed.

## Creating a new client's dashboard

1. Copy `vip/template.html` to `vip/<client-slug>.html` (e.g. `vip/jane-doe.html`).
2. Fill in `dashboardData` at the top of the `<script>` block:
   - `clientName`, `goal`
   - `today` — date, session summary, replay link
   - `nextSession` — date, prep note, scheduling link
   - `roadmap` — ordered phases, each with `status: "done" | "current" | "upcoming"`
   - `checklist` — trainings/resources to watch, each with a link
3. Commit and push. Once deployed, the client's link is:
   `https://<your-netlify-site>/vip/<client-slug>.html`
4. Send that link to the client (email, text, wherever you'd have shared the
   Notion doc before).

## After every session (the transcript workflow)

This is the "update the dashboard" loop the dashboard is built around:

1. Grab the session transcript (and the replay link, if separate).
2. Open this project in Claude Code and say something like:
   > "Here's today's transcript with [Client Name]. Can you update their VIP
   > dashboard (`vip/<client-slug>.html`) with today's session info?"
   Paste the transcript in the same message.
3. Claude reads the transcript and updates `dashboardData` in that client's
   file:
   - Moves the previously-`current` roadmap phase to `done` if it wrapped,
     and promotes the next phase to `current` (adding new phases if the
     session surfaced new work).
   - Rewrites `today.date` / `today.summary` to reflect the actual session,
     and sets `today.replayLink`.
   - Updates `nextSession` with the date/prep note/scheduling link discussed.
   - Replaces `checklist` with the trainings/resources assigned this
     session (carry forward anything still unwatched if it's still relevant).
4. Review the diff, then ask Claude to commit and push.
5. The client's existing link doesn't change — they'll just see the updated
   roadmap next time they open it. Nothing new to send unless it's their
   very first dashboard.

## Notes

- Pages are marked `noindex, nofollow` and aren't linked from site nav or
  the sitemap — they're only reachable by someone with the direct link.
  That's "unlisted," not password-protected; don't put anything in a
  dashboard you wouldn't want forwarded.
- Styling lives in `vip.css` (loaded alongside the site's `styles.css`), so
  brand updates to colors/fonts in one place apply to every client page.
