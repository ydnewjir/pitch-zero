# A2 NOTES — game systems (8 Dec 2026, ~19:50 WIB)

## Files changed
- `src/sim.js` — all A2 systems (see below).
- `src/main.js` — Space pass/tackle, F/click shoot with mouse-aim raycast,
  E tackle, white pulsing pass-target ring, GOAL banner 2.4 s, debug hook
  additions (`forceGoal`, `setClock`, `pass()`, `shoot()`, `tackle()`,
  `switchPlayer()`).
- `src/index.html` — hint + menu table list Space/F/E.
- `game/` rebuilt via `npm run build` (index-By67VLBk.js, 1.33 MB).
- QA harness: `/tmp/a2-qa.mjs` (26 checks; A1 harness `/tmp/a1-qa.mjs` kept).

## Systems implemented (all in sim.js, GDD §§3.3–3.12, 3.14)
- Passing: `computePassTarget` (60% alignment + 40% openness), 14 u/s to a
  lead point 0.35 s ahead, receiver trap radius ×1.3 for 0.8 s **and** receiver
  may trap a pass at up to 14 u/s (a 14 u/s pass never slows below the 6 u/s
  trap limit in time otherwise — found by QA-07 failing 0/10). Cooldown
  0.35 s. Live `passTargetId` drives the highlight ring.
- Shooting: `doShoot`/`shotParams` — 16 u/s ≤6 u → 24 u/s ≥18 u, error
  ±0.4 u ≤8 u → ±1.2 u ≥18 u, vy 2.5, own-half cap 17, sprint +10% speed /
  +25% error, mouse aim (fresh <1.5 s, clamped inside mouth) else auto-aim.
  No shot without possession; kickoff-taker lockout 1.0 s.
- Tackle: lunge +6 u/s for 0.18 s (~2.3 u), steal within 1.4 u, ball pops
  loose 3 u/s away from tackler, cooldown 0.9 s, whiff recovery 0.45 s at
  45% speed. 120° cone is judged **at lunge initiation** (a lunge starting
  behind the carrier cannot steal by running through his body).
- Switching: manual Q/Tab with 0.35 s lockout; auto-switch only on
  possession change (Blue gains → new owner; Red gains / loose / Blue GK
  owns → nearest Blue outfield). `setControl` refuses GK.
- Teammate AI: shifted home (ball.x×0.4, ball.z×0.3); priorities receiver →
  loose-ball chase (nearest only, human >4 u away) → press carrier to 1.8 u
  (nearest only, never tackles) → hold home. Speed 6.0.
- Opponent AI: same brain mirrored, 0.25 s reaction tick: shoot ≤14 u if
  lane (±12° cone, no Blue within 2.5 u) clear; pass if 2+ Blue within 3 u
  or held >4 s; else dribble toward goal steering 2 u off nearest defender.
  Off-ball Red makes a far-post run. Speed 6.5.
- GK AI: Track (line ±21.2, z = clamp(ball.z×0.55, ±2.6), 5 u/s); Rush
  (threat <8 u moving toward goal → 3 u off line, never leaves box); Dive
  (shot predicted crossing within 1.6 u **of goal centre**, speed >12 →
  lunge 9 u/s **along the line only**); save contact <0.95 u: catch <20 u/s,
  else parry at ×0.4 deflected 120° back-sideways (a 60° forward parry could
  itself cross the line); Distribute 0.6 s after catch, 12 u/s ground pass
  to the more open outfielder. GK never dribbles: any GK possession →
  distribute.
- Goal/kickoff: GOAL freeze 2.5 s → KICKOFF state 0.8 s (positions reset,
  conceding team's FW owns ball at centre) → PLAY. Clock frozen in
  GOAL/KICKOFF. Goal checked BEFORE clock expiry (goal on the expiry frame
  counts, then FULLTIME). Own goal counts for opponent (segment test is
  direction-agnostic). Goal detection (segment + latch) unchanged from A1.
- Timer: 120 s, ticks only in PLAY. FULLTIME overlay unchanged (R → COUNTDOWN
  0–0 2:00; Esc → menu; R also works in PAUSE). Draw allowed, no golden goal.

## Bugs found & fixed during A2 QA
1. GK dive moved the GK to x=21.5 facing +X, putting the owned ball at
   22.15 (past the goal line); the next distribute/step-back scored an own
   goal for Blue. Fix: GK dives laterally only (stays at homeX 21.2).
2. Auto-switch set control to the Blue GK after a save-catch; the bot (and a
   human's Q) could then dribble the GK upfield and shoot with him. Fix:
   `setControl` refuses GK; auto-switch sends control to nearest outfield.
3. GK dive gate was |crossZ − gk.z| ≤ 1.6: a GK tracking a wide shooter sat
   off-centre and centre shots beat him without a dive. Fix: gate is
   |crossZ| ≤ 1.6 (crossing near goal centre).

## Tuning (QA-12 gate, GDD order: GK dive → aim error → shot speed)
- Red far-post aim share: 35% → 20% → 15% (centre-only aim is saved ~100%,
  so goals must come from corner aims; 15% gives mean 3.6).
- Harness Blue bot mirrors it (15% corner aim, pass rate 2%/step → 0.2%/step
  — the bot was passing within ~0.8 s of every attack and almost never shot).
- No changes to GK dive speed (9), aim error, or shot speed.
- QA-12 final (10 bot matches): `2-1 1-3 1-0 1-1 2-4 2-0 5-2 0-2 1-3 4-1`,
  mean 3.6 total goals, wins B5/R4/D1, zero 0–0.

## Exit checks — all sim-level node (`node /tmp/a2-qa.mjs`), 26/26 PASS
- QA-06 possession stability: 96 owner changes, 0 unexplained.
- QA-07 passing: 10/10 reach highlighted target within 1.5 s.
- QA-08 tackle: timed 8/10, mistimed 0/10.
- QA-09 switching: 14 changes in a full match (≤24 allowed), 0 while Blue
  owns the ball; manual lockout verified (2nd switch within 0.35 s = null).
- QA-10 shooting: 5 u→16.0, 10 u→18.7, 20 u→24.0 u/s; no shot without
  possession (returns 0); own-half capped 17.0.
- QA-11 goal detection: 20/20 scripted crossings exactly +1, 0 double-count;
  goal on expiry frame counts then FULLTIME (1–0).
- QA-12 scoreline: mean 3.6 (2–5), neither side >70% wins (B5/R4), zero 0–0.
- QA-15 GK: centre saved 10/10 (≥70%), far-post from 8 u scored 10/10
  (≥60%), distribute 0.60 s after catch (≤1.5 s).
- QA-16 completable: FULLTIME at 120.02 s of PLAY; R → COUNTDOWN 0–0 2:00;
  Esc → MENU; GOAL (2.5 s) → KICKOFF (0.8 s) → PLAY, conceding team kicks
  off (owner red-FW); kickoff shoot lockout verified.
- A1 harness re-run: 22/23 — the 1 failure is the outdated A1 expectation
  "back to PLAY 2.0 s after a goal"; A2's GOAL (2.5 s) + KICKOFF (0.8 s)
  returns to PLAY at 3.32 s with score 1–0 (verified separately).
- `npm run build` OK; `node --check` on bundle OK; `game/index.html` zero
  external refs (only three.js doc-comment URLs in the bundle, as in A1);
  `src/` zero `fetch(`.

## UNVERIFIED (real browser — headless Chrome cannot render, as in A0/A1)
- No render, console-error check, or screenshot. Needs parent live-browser
  check: pass ring visible while Blue owns ball, Space/F/click work, GOAL
  banner + KICKOFF flow visible, FULLTIME overlay, HUD readable.

## Known bugs / left for A3/A4
- No player–player collision: a dribbler can walk through a defender/GK;
  defence relies on tackling + GK saves, not body blocks.
- Loose ball dominates bot matches (~45 s of 120 s PLAY): after parries and
  long passes the ball rolls far and chases take 1.5–3 s. No stuck-ball
  nudge yet (GDD watchdog is A3/A4 scope).
- GK parry at ≥20 u/s can still send the ball toward a Red/Blue outfielder
  for a rebound goal — by design (parry, not catch).
- Blue AI teammate never shoots or tackles (by design); if the human idles,
  Blue scores only via dribble-ins/AI traps.
- `events[]` is capped at 50 — long matches lose early events (debug only).
