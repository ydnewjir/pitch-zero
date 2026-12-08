# PITCH ZERO — Stylized Arcade Football

A browser 3D soccer game: flat-shaded low-poly, Three.js r187 (pinned), hand-rolled
physics, procedural animation, DOM HUD. Built for the make.fun bounty
**"Make the best soccer game"** ($100 USDC, ends 8 Dec 2026 23:00 WIB).

Status: **A0 scaffold** — shell only. No game code yet; A1 writes the game.

## How it's built

| File | System |
|---|---|
| `main.ts` | Entry program (Node ≥ 22.18, stdlib only). Copies `game/` + `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `out/dossier.json` via `buildDossier` from `vendor/makefun-game.ts`. It does **not** generate the game — it packages it. Copied verbatim from the kit starter. |
| `vendor/makefun-game.ts` | make.fun dossier library, copied **unchanged** from the kit (sha256 `dc671875…`). |
| `src/` | Game source of truth: `index.html` (shell + DOM HUD) + `main.js` (renderer shell). |
| `game/` | **Build output** — the playable static game. `npm run build` (Vite) regenerates it from `src/`. Committed, because the entry ships it. |
| `screenshots/` | 3–4 real renders of the game (PNG/JPEG, ≤ 256 KiB each). First by name is the cover. Empty at A0 — A1/A2 take real screenshots. |
| `serve.ts` | Tiny static server for `game/` on http://localhost:8080 (kit starter, stdlib only). |
| `package.json` | Pins `three@0.187.0` exact; `vite@8.4.2` as dev tooling. |
| `shots.json` | (A2) Shot definitions `?shot=start|play|end&seed=1` for reproducible screenshots. |

## Commands

```sh
npm install          # install pinned deps, writes package-lock.json
npm run build        # vite build: src/ -> game/
npm run serve        # node serve.ts — game/ on http://localhost:8080
npm run dossier      # mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node cli/makefun.mjs check --kit . --repo <repo> --transcripts transcripts.tar.gz  # kit check (needs kit cli + bundle; see RULES.txt)
```

Direct build (no npm): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

## Rules the entry must meet (from the kit)

- Offline in a desktop browser from static files; keyboard + mouse; no network requests.
- Pitch, two goals, two teams, a ball, scoreboard, clock, a match that can end.
- `game/index.html` ≤ 1 MiB; `game/` ≤ 993 entries / 48 MiB; screenshots ≤ 4, each ≤ 256 KiB.
- Public repo, OSI licence (MIT), created after the bounty opened (7 Dec 2026 16:00 UTC).
- Original art, sounds, names — no licensed assets, no copy of a commercial game.
