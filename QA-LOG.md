# QA LOG — PITCH ZERO, Track A Phase A4 (regression + submission readiness)

**Date:** 2026-12-08, ~19:13–19:25 WIB. **Build under test:** final tree after A3
(`game/assets/index-z_XtTp4H.js`, 1,349,148 bytes; `game/index.html` 7,073 bytes).
**Method:** sim-level node harnesses only. Headless Chrome in this VM cannot render
(A0/A1/A3 proved the output path non-functional), so every browser-only item is
marked UNVERIFIED-browser-only, not passed. No fake screenshots, no fabricated
FPS/console numbers. No P0 failures found; no code was changed in A4.

## Regression harnesses re-run on the final build

| Harness | Result | Command |
|---|---|---|
| A1 `/tmp/a1-qa.mjs` | **22/23 PASS** (1 known outdated expectation, see QA-11 note) | `node /tmp/a1-qa.mjs` |
| A2 `/tmp/a2-qa.mjs` | **26/26 PASS** | `node /tmp/a2-qa.mjs` |
| A3 `/tmp/a3-qa.mjs` | **43/43 PASS** | `node /tmp/a3-qa.mjs` |
| A4 extra `/tmp/a4-qa.mjs` | **5/5 PASS** (QA-03b, QA-13, QA-14) | `node /tmp/a4-qa.mjs` |
| A4 targeted `/tmp/a4-qa13.mjs` | **PASS** (≤1 Blue within 3u of ball) | `node /tmp/a4-qa13.mjs` |

## Per-item QA-01–QA-22

| ID | Result | Evidence / reason |
|---|---|---|
| QA-01 Boot, no errors | **PASS (file-level only) / UNVERIFIED-browser-only** | `game/index.html`: valid HTML5 (`<!doctype html>`, lowercase is valid), 1 script ref `./assets/index-z_XtTp4H.js` exists (1,349,148 bytes), 0 external refs in index.html, `node --check` on bundle OK. serve.ts: `GET /` 200, `GET /?shot=play` 200, `GET /assets/index-z_XtTp4H.js` 200. Menu <3 s, non-blank canvas, zero console/page errors: UNVERIFIED — no working headless render in this VM. |
| QA-02 Movement | **PASS (sim)** | A1 harness: W 600 ms → dx 3.64 u, dz 0.00; v≈0 within 0.5 s of release. |
| QA-03 Sprint | **PASS (sim)** | A1: sprint/walk ratio 1.48 (≥1.35). A4 extra: sprint-with-ball 4.07 u vs walk-with-ball 3.64 u over 600 ms, ratio 1.12 (≤1.15). |
| QA-04 Keyboard + mouse | **PARTIAL (static) / UNVERIFIED-browser-only** | DOM has 3 buttons: `start-btn` (KICK OFF), `restart-btn` (PLAY AGAIN), `menu-btn` (MENU). No on-screen PASS/SHOOT buttons exist in `src/index.html` or `src/main.js` (only `createElement('canvas')` calls) — deviation from GDD §3.14, non-P0: click-to-shoot via mouse aim is the mouse path. Whether any button is dead/covered: UNVERIFIED (browser-only). |
| QA-05 Ball/wall/post, no tunnelling | **PASS (sim)** | A1: 50 max-speed (26 u/s) shots, 0 tunnelling, 0 NaN; 19/50 bounced off a wall. |
| QA-06 Possession stability | **PASS (sim)** | A2: 96 owner changes in a full bot match, 0 unexplained. |
| QA-07 Passing | **PASS (sim)** | A2: 10/10 reach highlighted target within 1.5 s. |
| QA-08 Tackle timing | **PASS (sim)** | A2: timed 8/10, mistimed 0/10. |
| QA-09 Player switching | **PASS (sim)** | A2: 14 changes in a full match (≤24 allowed), 0 while Blue owns ball; manual lockout verified (2nd switch within 0.35 s = null). |
| QA-10 Shooting + mouse aim | **PASS (sim, speeds) / UNVERIFIED-browser-only (mouse-aim landing)** | A2: 5 u→16.0, 10 u→18.7, 20 u→24.0 u/s; no shot without possession (returns 0); own-half capped 17.0. Mouse-aimed shots landing within 1.0 u of aim point needs the browser raycast — UNVERIFIED. |
| QA-11 Goal detection | **PASS (sim)** | A2: 20/20 scripted crossings exactly +1, 0 double-count; goal on expiry frame counts then FULLTIME (1–0). A1's 1 "failure" is its outdated expectation "back to PLAY 2.0 s after a goal": A2's GOAL (2.5 s) + KICKOFF (0.8 s) returns to PLAY at 3.32 s with score 1–0 — verified separately in A2, not a bug. |
| QA-12 Scoreline sanity | **PASS (sim)** | A2: 10 bot matches `2-1 1-3 1-0 1-1 2-4 2-0 5-2 0-2 1-3 4-1`, mean 3.6, B5/R4/D1, zero 0–0. |
| QA-13 Teammate AI shape | **PASS (sim, with a caveat)** | A4 extra: pairwise Blue distance at 30 s PLAY = 15.71 u (≥4). Press-count clause ("only one Blue within 3 u when Red owns"): targeted check PASS (count 1) but Red lost possession to a shot/GK catch inside the 2 s window, so the clause was sampled in a Blue-owning state, not a sustained Red-owning one — treat as weakly evidenced, not a full pass. |
| QA-14 AI not stuck | **PASS (sim)** | A4 extra: max stuck-ball time 0.00 s in a full bot match (nudge fires at 3 s on a dead ball); max player stationary time 0.08 s at end-of-match snapshot. |
| QA-15 Goalkeeper responds | **PASS (sim)** | A2: centre saved 10/10 (≥70%), far-post from 8 u scored 10/10 (≥60%), distribute 0.60 s after catch (≤1.5 s). |
| QA-16 Match completable / ends | **PASS (sim)** | A2: FULLTIME at 120.02 s of PLAY; R → COUNTDOWN 0–0 2:00; Esc → MENU; GOAL (2.5 s) → KICKOFF (0.8 s) → PLAY, conceding team kicks off (owner red-FW); kickoff shoot lockout verified. |
| QA-17 Human playability | **UNVERIFIED** | Needs a human playtest (2 matches). No human played this build. |
| QA-18 Stable FPS | **UNVERIFIED** | Needs headed desktop Chrome. No render possible in this VM; no FPS number measured or claimed. |
| QA-19 HUD / readability / screenshots | **PASS (sim-level) / UNVERIFIED (visual)** | A3 (43 checks): score/clock vs debug state, clock frozen in GOAL, all 12 HUD ids exist, pill score bug (blue/red blocks + yellow clock chip), state-label below scoreboard, rings follow controlled player / owner / pass target. Whether rings/HUD are actually readable in a rendered frame: UNVERIFIED — no screenshots exist yet. |
| QA-20 Offline / static files | **PASS (static)** | `src/`: zero `fetch(`, zero external URLs. `game/`: only URLs are three.js doc-comment URLs (37 hits, all comments/docs — e.g. wikipedia/mdn links in three.js source); the 2 `fetch(` hits in the bundle are Vite's modulepreload helper (`fetch(link.href, …)` on the local module link, line 28) plus one doc comment mentioning `fetch()` — no external request. `game/` = 2 files, 1.3 MiB, self-contained. serve.ts serves it 200. `file://` load: UNVERIFIED (browser-only). |
| QA-21 No console errors (full session) | **UNVERIFIED** | Browser-only; no render in this VM. |
| QA-22 Regression | **PASS (sim-level)** | This run: A1 22/23 (1 known outdated expectation), A2 26/26, A3 43/43, A4 extra 5/5. Screenshot diff: NOT RUN — no screenshots exist. |

## Vendor / starter integrity (final tree)

| File | sha256 | Match kit starter |
|---|---|---|
| `vendor/makefun-game.ts` | `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129` | YES — byte-identical to `kit-download/best-soccer-game-20261207-1600-kit/starter/vendor/makefun-game.ts` |
| `main.ts` | `a49a31dd51632fd11417659de17355afb52473c166ec58c2e3d4ce955aadf14e` | YES |
| `serve.ts` | `f792cf3350c9b1789b2e576584b6db14000d20ab00cf05569fb4fe474b45522f` | YES |
| `LICENSE` | `babfa6d8ce941605e507993e42790165d6c98c48365eedbdcdd5350ed6e0ed55` | YES |

## Dossier dry run (final tree)

- Command: `rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- Result: **exit 1. `out/game/` copied correctly; dossier refused for exactly one reason:
  `dossier: screenshots/ holds no image (the first by name is the cover)`.**
  No other refusal. This is the expected failure while `screenshots/` is empty.
- Fixture test (proves the dossier path, NOT a real dossier): same files copied to
  `/tmp/dossier-fixture` with the kit starter's screenshots → **exit 0**,
  `out/dossier.json` written (263,575 bytes), schema `makefun/dossier/v1`.
  Fixture files were never placed in `build/`; `build/screenshots/` is still empty.

## Known issues (carried from A2/A3 + new)

1. **Screenshots uncaptured** (S1–S4) — live-browser capture only; recipe in A3-NOTES.md.
2. **No render / console-error / FPS verification possible headlessly** (QA-01, QA-17, QA-18, QA-21, and the visual half of QA-19 all UNVERIFIED).
3. **No player–player collision** (A2): a dribbler can walk through a defender/GK; defence relies on tackling + GK saves.
4. **Loose ball dominates bot matches** (~45 s of 120 s PLAY); A3 nudge only fires on a fully dead ball, which chasers usually prevent.
5. **Corner flags are rounded blobs**, not triangular pennants (deliberate cheap read).
6. **`?shot=goal` holds GOAL forever** (`goalT=60` + banner guard) — by design for the screenshot; that tab must be reloaded to play again. R does nothing in GOAL state.
7. **`events[]` capped at 50** — long matches lose early events (debug only).
8. **NEW (A4, non-P0): no on-screen PASS/SHOOT buttons** — GDD §3.14 lists them; only keyboard Space/F and click-to-shoot exist. Menu buttons (KICK OFF / PLAY AGAIN / MENU) do exist.
9. **NEW (A4, weak evidence): QA-13 press-count clause** — sampled only in a Blue-owning state; not a fail, but not a full pass either.
10. **GK parry at ≥20 u/s can rebound to an outfielder for a rebound goal** — by design (parry, not catch).

No P0 issues found in A4. No code was changed; nothing to re-run.

## Pre-submission checklist

| # | Item | Status | Owner / next step |
|---|---|---|---|
| 1 | Repo: public GitHub `github.com/ydnewjir/pitch-zero`, MIT licence | **BLOCKED** | **User** — create the repo on github.com (App `meta-muse-ai` 403 on create; App not installed). Then install the App on it. Parent to push after. |
| 2 | Commit sha of the pushed final tree | **MISSING** (no git repo exists in `build/` yet) | **Parent** — init/push after repo exists; record sha. |
| 3 | `main.ts` on Node 22, stdlib only | **READY** | Verified verbatim vs kit starter (hash above); dry run copies `game/` correctly. |
| 4 | `vendor/makefun-game.ts` unchanged | **READY** | Byte-identical, hash above. |
| 5 | `game/` self-contained, offline | **READY (static)** | Zero external loads; see QA-20. `file://` load still UNVERIFIED. |
| 6 | Screenshots S1–S4 (≥1280×720, each ≤256 KiB, real renders, first by name is cover) | **MISSING** | **Parent (live browser)** — recipe in A3-NOTES.md §LIVE-BROWSER CAPTURE RECIPE: `node serve.ts --port 8080`, `?shot=menu|play|goal|fulltime` → `build/screenshots/01-menu-kickoff.png`, `02-mid-play.png`, `03-goal.png`, `04-full-time.png`. |
| 7 | Transcripts bundle (`transcripts.tar.gz`) | **MISSING — parent's call** | Per RULES.txt §The transcript gate: the bundle must carry the AI agent sessions that built the entry (this build's Muse sessions), plus the run record (`makefun-run.json`, written by `bundle`), the system prompt (`--system-prompt`, or a declared `--gap`), instruction files, and the five declared facts (`--harness --harness-version --provider --model --effort`). Command: `node cli/makefun.mjs bundle --repo <repo> --system-prompt <file> --effort <level> --out transcripts.tar.gz --redact "<full name>"`. Gate thresholds include: ≥30% authored lines (`thinking_reproduces`), ≥5 assistant turns, ≥2 file writes revising, sessions inside the competition window (opened 2026-12-07 16:00 UTC). **Do not fabricate one** — it must be built from the real session records by whoever holds them (parent). Note: `handed_over_places none` — a handed-over (self-exported) session ranks but takes no paid place. |
| 8 | Wallet keypair (Solana, payout wallet) | **MISSING — user only** | **User** — create `wallet.json` (solana-keygen JSON, array of 64 numbers, chmod 600) with the kit's Node one-liner (RULES.txt §Enter step 1), then `login --keypair wallet.json --origin https://make.fun` (user approves the link/code) or `register`. The keypair signs the entry message (valid 10 min, one entry) and is the payout wallet. **No agent creates or requests keys.** |
| 9 | README with the 3 live make.fun badges + GitHub About (website on make.fun, topic `makefun`) | **NOT VERIFIED** | **Parent** — README.md exists in `build/` but badge/About conformance was not checked in A4; verify before submit (RULES.txt §Enter step 4: `repo_readme` / `repo_about` checks). |
| 10 | `check` passes | **NOT RUN** (needs 1, 2, 7) | **Parent** — `node cli/makefun.mjs check --kit . --repo <repo> --transcripts transcripts.tar.gz`. Checks LICENSE, entrypoint, size caps, transcript gate with now as receipt time. Site-only checks (repo public/yours/created-after-open, holds the commit, no copy of another entry) print as checked at submission. |
| 11 | QA-22 green on final build, run recorded | **READY (sim-level)** | This log. Screenshot diff + browser items still open (see QA-01/17/18/19/21). |
| 12 | Screenshots eyeballed | **BLOCKED on 6** | **Parent** — eyeball S1–S4 in the live browser (HUD readable, pass ring visible on S2, R restarts from full-time). |
| 13 | Submission limits | **READY / 0 used** | RULES.txt line 106: at most **10 submissions per entrant per UTC day and 20 in all**. Nothing submitted yet. Deadline 2026-12-08T16:00:00Z (**23:00 WIB**); code freeze 22:00 WIB. |

## Verdict (game itself, assuming repo + screenshots + transcripts + wallet were in place)

**GO for submission.** All sim-level QA passes on the final build (A1 22/23 with the
one failure being an outdated expectation, A2 26/26, A3 43/43, A4 extra 5/5), zero P0
issues, vendor/starter files byte-identical, `game/` self-contained, dossier path
proven (fails only on the missing screenshots, as expected). The remaining risk is
entirely in the UNVERIFIED-browser-only items (real render, console errors, FPS,
human feel, mouse-aim landing) and the four missing submission pieces — none of
which is a defect in the game code as far as this VM can test.
