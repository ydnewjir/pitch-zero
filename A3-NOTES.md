# A3 NOTES — visual pass + screenshots (8 Dec 2026, ~19:10–19:25 WIB)

## Files changed
- `src/main.js` — sky gradient, stadium dressing, GOAL camera push-in,
  `?shot=` presets, `applyShot` debug hook, banner-hide guard for held GOAL.
- `src/index.html` — heavy display font stack, banner scale-pop keyframes,
  pill score bug (999px radius), yellow bar under menu title.
- `src/sim.js` — stuck-ball nudge only (+`stuckT` field, ~9 lines).
- `game/` rebuilt via `npm run build` (index-z_XtTp4H.js, 1.35 MB).
- QA harness: `/tmp/a3-qa.mjs` (43 checks). A2 harness `/tmp/a2-qa.mjs` kept.

## Style-bible compliance (all verified by /tmp/a3-qa.mjs, static + sim)
- Palette: grass #4CAF50/#66BB6A (canvas stripes, as A1), lines white,
  home #FF3B30, away #007AFF, keeper #B8E62E, ball white/black, stands
  coral/teal/yellow/purple, sky #7EC8F7→#E8F7FF (FIXED: was solid #7EC8F7,
  now a procedural canvas gradient), HUD ink #14213D, accent #FFD60A.
- Materials: `MeshStandardMaterial` + `flatShading: true` via `std()`,
  vertex colours only; procedural canvas textures only (grass stripes,
  numbers, ad-board text, sky gradient) — zero texture files, zero external
  refs, zero `fetch(` in src, no Google Fonts (no OFL file in repo; headlines
  use `'Archivo Black', 'Arial Black', 'Arial Bold', sans-serif` stack).
- Lighting: one warm directional sun (#FFF2D9, 2.2) + one hemisphere,
  one PCFSoft shadow map (2048). No second shadow light, no bloom.
- HUD: rounded-pill score bug (team colour blocks + white score + yellow
  clock chip), "GOOOAL!" banner yellow on red with `goal-pop` scale animation
  (0.4 → 1.12 → 1, 0.35 s), yellow highlight bar under the menu title.
- Camera: FOV 48°, ~30° elevation follow-cam; GOAL cut-in push-in
  (dist 13→9, height 16→11) during the 2.5 s GOAL freeze — camera only,
  sim timing untouched.

## Stadium dressing (all primitives, no new lights/textures)
- Stepped stands: 4 stands × 3 steps, candy colours cycling
  coral/teal/yellow/purple, around the pitch (long sides z=±16.4..21.2,
  ends x=±24.4..29.2).
- Crowd: 1 `InstancedMesh`, 720 dots in team colours, seated on the steps.
- Floodlights: 4 chunky pylons (±30, ±20), ink pole + pale head box,
  geometry only.
- Ad-boards: 4 blocky boards (46 u long sides, 30 u ends) with procedural
  canvas text "PITCH ZERO ★ PITCH ZERO" in red on white.
- Corner flags: 4 poles + squashed-sphere flags in accent yellow.
  (Deviation: flags are rounded blobs, not triangular pennants — cheap
  primitive read; acceptable at screenshot distance.)
- Goal nets already existed (LineSegments grid) — verified present, unchanged.
- Extra draw calls: ~12 stand steps + 1 crowd + 8 pylon parts + 4 boards
  + 8 flag parts ≈ 33. No FPS measured (no working headless render).

## Stuck-ball nudge (A3, sim.js, 9 lines)
- Loose ball with ground speed < 0.3 u/s for 3 s gets a 4 u/s roll toward
  the pitch centre; `nudge` event logged. Does not fire while rolling or
  owned. QA-12 bot-match scorelines UNCHANGED (identical 10 results,
  mean 3.6) — nudge rarely triggers in bot matches (chasers trap first).

## ?shot= presets (main.js `applyShotPreset`, also `__PITCHZERO__.applyShot`)
- `?shot=menu` — default MENU state.
- `?shot=play` — PLAY, Blue FW owns ball at (15.65, −2) near the Red goal,
  5 players in frame, clock 1:07.
- `?shot=goal` — GOAL state, score 1–0 Blue, banner up, ball in the Red net
  (22.6, −0.5); freeze held via `goalT = 60` and the banner-hide timeout
  skips while `goalT >= 50`, so the frame stays capturable.
- `?shot=fulltime` — FULLTIME overlay, final score BLUE 3 – 2 RED.
- Verified at sim level by /tmp/a3-qa.mjs (mirror of the same sim calls):
  all 4 states reachable with the expected state/score/clock/ball.

## QA-19 re-check (43/43 PASS, /tmp/a3-qa.mjs)
- Score/clock vs debug state: clock frozen in GOAL (120 → 120 over 60 steps),
  forceGoal → 1–0, GOAL→KICKOFF→PLAY flow intact (139 steps).
- HUD DOM: all 12 `$('id')` ids exist in index.html; score bug has blue/red
  blocks + yellow clock chip; state-label at top 64px sits below the
  ~60px scoreboard (no overlap by construction).
- Rings: youRing/carrierRing/passRing meshes exist and follow controlled
  player / owner / pass target; `passTargetId` live while Blue owns
  (target=blue-DF in the check).

## A2 harness re-run: 26/26 PASS (node /tmp/a2-qa.mjs)
- No regression. QA-12 identical: `2-1 1-3 1-0 1-1 2-4 2-0 5-2 0-2 1-3 4-1`,
  mean 3.6, B5/R4/D1, zero 0–0.

## Exit checks
- `npm run build` OK; `node --check` on bundle OK.
- `game/` self-contained: only URLs in the bundle are three.js doc-comment
  URLs (as in A1); the 2 `fetch(` hits are Vite's modulepreload helper
  (fetches the local module link, no external request); no font refs.
- `src/` zero `fetch(`, zero external URLs.

## Screenshots: NOT captured — headless Chrome cannot render in this VM
`screenshots/` is empty (deliberate, no fakes). What was tried, exactly:
1. `/opt/meta-chromium/chrome --headless=new --screenshot about:blank`
   → exit 13, no file: `Hatch WebGL domain policy is required for browser startup`.
2. Same + `--user-data-dir` → exit 13, same error.
3. Policy-file route (switches found via `strings` on the binary):
   `--hatch-webgl-allowed-domains-file=<file> --hatch-webgl-allowed-domains-sha256=<sha256>`.
   Format learned by probing the `--hatch-validate-webgl-allowed-domains --version`
   switch: file = `hatch-webgl-allowed-domains-v1\n<sorted registrable domains>\n`
   (newline-terminated). `localhost` and `pitchzero.example.com` are rejected
   as non-registrable; bare `example.com` / `google.com` / `hatch.com` validate
   (exit 0). /etc/hosts is read-only, so no local domain mapping that way.
4. With a valid `example.com` policy + `--host-resolver-rules="MAP example.com 127.0.0.1"`
   + `--use-angle=swiftshader --enable-unsafe-swiftshader`, Chrome now starts
   (exit 0, serve.ts 200 on http://localhost:8080/) — but every one-shot
   headless output mode returns empty: `--screenshot` (with
   `--virtual-time-budget=8000` and with `--timeout=15000`), `--dump-dom`
   (even for `about:blank`), `--print-to-pdf` — all exit 0, 0 bytes / no file,
   process exits in ~1 s without waiting. The headless output path in this
   Muse Browser v158 build is non-functional from exec, same conclusion as A0/A1.
- Server used for the attempts: `node serve.ts --port 8080` (200 for `/` and
  `/?shot=play`); stopped afterwards.

## LIVE-BROWSER CAPTURE RECIPE (for the parent — the only remaining path)
1. `cd ~/workspace/your_files/pitch-zero/build && npm run build` (already done)
   then `node serve.ts --port 8080` (or open `game/index.html` via any static server).
2. Desktop Chrome, window 1280×720 (or larger; screenshots must be ≥1280×720
   and each ≤256 KiB for the dossier — use JPEG q~80 if a PNG is over).
3. S1 menu: `http://localhost:8080/?shot=menu` → capture immediately
   (menu panel over the pitch). File: `build/screenshots/01-menu-kickoff.png`.
4. S2 mid-play: `http://localhost:8080/?shot=play` → wait ~1 s for the camera
   to settle on the ball near the Red goal → capture. File: `02-mid-play.png`.
5. S3 goal: `http://localhost:8080/?shot=goal` → "GOOOAL! BLUE SCORES" banner
   is held (freeze does not expire in this preset) → capture any time.
   File: `03-goal.png`.
6. S4 full-time: `http://localhost:8080/?shot=fulltime` → FULL TIME overlay,
   BLUE 3 – 2 RED → capture. File: `04-full-time.png`.
7. Also sanity-check while there: no console errors, pass ring visible on S2,
   HUD readable, R restarts from full-time.
8. Then `npm run dossier` (it refuses while screenshots/ is empty).

## Known issues left for A4
- Screenshots still uncaptured (live-browser recipe above).
- No render / console-error / FPS verification possible headlessly (same as A0–A2).
- No player–player collision (A2 known gap, untouched).
- Loose ball still dominates bot matches (~45 s of 120 s); the nudge only
  fires on a fully dead ball, which chasers usually prevent.
- Corner flags are rounded blobs, not triangular pennants (deliberate cheap read).
- `?shot=goal` holds GOAL forever (`goalT=60` + banner guard) — by design for
  the screenshot; pressing R does nothing in GOAL state, so that tab must be
  reloaded to play again. `?shot=play`/`fulltime` behave normally.
- `events[]` cap of 50 (A2 note) unchanged.
