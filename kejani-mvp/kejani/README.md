# KE JANI? (কে জানে?) — MVP

Everyone knows something. Nobody knows everything.

## Run it
Needs Node 18 or newer. The app is already built, so there is nothing to install.

    node dist/server.js

Open http://localhost:3000. To try it alone, open a second window and join with the invite link.
Phones on the same Wi-Fi can use http://YOUR-COMPUTER-IP:3000.

## Put it online
The server keeps live connections open, so it needs a host that runs a long-lived Node process
(for example Render, Railway, Fly.io or your own VPS). It is **not** set up for Vercel.
Use the Dockerfile, or start command `node dist/server.js`. Run exactly one instance.
Use HTTPS (most hosts add it); WebSockets then switch to wss automatically.

## Environment variables
| Name | Default | Meaning |
|---|---|---|
| PORT | 3000 | Listen port |
| DATA_FILE | rooms.json beside `dist/` | Where rooms are saved so a restart keeps matches |
| TRUST_PROXY | unset | Set to 1 behind a host's proxy so rate limits see real IPs |

There is no database, so there are no migrations. On hosts with temporary disks, a redeploy clears rooms.

## Change the code
    npm install
    npm run build
    npm test
    npm run typecheck
    python3 tests/e2e.py    # needs Python Playwright + Chromium

- `server/case01.ts` story text and suspects (server only)
- `server/game.ts` rules, roles, private views, chat
- `server/index.ts` connections, timers, reconnect, saving
- `client/` React screens and styles

## Rules as built
- 2–3 players: cooperative; the thief is a suspect nobody plays. 4–10 players: one player is the thief.
- At least 6 suspects. Exactly one matches all three traces; no two traces are enough.
- The thief, traces and roles are re-rolled every match. The story stays the same.
- Ties: the Detective's vote decides; otherwise the thief escapes.
- One random event per match (can be switched off).

## Differences from the full brief
- Node + WebSockets + a JSON file instead of Supabase/PostgreSQL/Vercel; plain CSS instead of
  Tailwind, Framer Motion and Lucide. No packages could be installed where this was built.
- Guests only: no accounts, profiles, friends or statistics.
- Not built yet: public rooms, solo practice, cases 02–10, sound, cosmetics, leaderboards.
- Informant gets one random clue from a player (no two-way bargaining).
- Reports are only stored in the data file; there is no moderator screen. Host can remove players
  in the lobby and results screens only.
- The profanity filter is a short word list.
