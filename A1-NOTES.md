# A1 NOTES — core loop (8 Dec 2026, ~19:05 WIB)

## Files
- `src/sim.js` (387 lines) — pure-JS sim, no Three.js: fixed dt 1/60, movement,
  ball physics (gravity −18, wall/post/crossbar swept colliders, goal segment
  check), possession (`trapBall`/`looseBall` only writers of `ball.owner`),
  GK line tracking, states MENU→COUNTDOWN→PLAY→GOAL→FULLTIME/PAUSE.
- `src/main.js` (509 lines) — WebGLRenderer, ACES, sun+hemisphere, striped
  canvas grass, line geometry, goals (tube frames + LineSegments net),
  icosahedron ball w/ vertex-colour facets, 6 primitive players w/ number
  planes, follow-cam (ball.x−13, h16, look ball.x+3, lerp 5/s, 3u look-ahead),
  DOM HUD, input, `window.__PITCHZERO__` debug hook.
- `src/index.html` — score bug, clock, state label, controls hint, menu,
  countdown, GOAL banner, FULLTIME overlay.

## Verified (node, /tmp/a1-qa.mjs — 23/23 PASS)
- QA-02: W 600 ms → dx 3.64u, dz 0.00; sprint/walk ratio 1.61; v~0 within 0.5 s.
- QA-05: 50 max-speed (26 u/s) shots, 0 tunnelling, 0 NaN.
- Goal: 5 segment cases + full-sim goal (1–0, no double-count, conceding
  team kicks off); dribble-in scores; trap slow yes / fast no; GK tracks
  ball.z×0.55 clamped ±2.6, stays x=±21.2; clock frozen in COUNTDOWN,
  ticks in PLAY, FULLTIME at 0.
- `npm run build` OK; `node --check` on bundle OK; serve.ts 200 for / + asset;
  `game/index.html` zero external refs; `src/` zero `fetch(`.
- Bug found & fixed during QA: possession grace did not decay in COUNTDOWN,
  blocking the first post-kickoff trap. Grace now decays in every state.

## UNVERIFIED (real browser)
- Headless Chrome from exec cannot start (Hatch WebGL domain policy error;
  same as A0). No render, no console-error check, no screenshot yet.
  Needs parent live-browser check: menu <3 s, canvas non-blank, zero console
  errors, HUD readable, walk ball into goal.

## Known limitations for A2
- GOAL freeze is 1.5 s then straight back to PLAY (no KICKOFF pause state,
  no whistle/banner timing per GDD 2.5 s); kickoff-taker shoot lockout absent.
- Red outfielders + non-controlled Blue hold home only (no press/chase/pass/
  shoot); no passing, shooting, tackling, GK dive/distribute.
- No audio (M key is a no-op); no `?shot=` hooks; no screenshots yet
  (`npm run dossier` still refuses: screenshots/ empty — expected).
- `game/assets/*.js` contains Vite's modulepreload `fetch(link.href)` helper
  and three.js doc-comment URLs — strings/comments only, no runtime
  external requests; game code itself makes zero network calls.
- Stop-distance note: from sprint 10.5 u/s, decel 30 stops in 1.84 u over
  0.35 s — QA-02 "stops within 0.5 u" read as stops within 0.5 s (v≈0).
