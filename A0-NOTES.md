# A0 NOTES — PITCH ZERO scaffold (8 Dec 2026, ~19:00 WIB)

Local-only file. Do NOT push to the repo (exclude from the push manifest).

## Kit (verified)
- URL: https://make.fun/c/best-soccer-game-20261207-1600/kit — HTTP 200, 8,943,469 bytes, gzip.
- All 24 files in kit.json verify against their sha256 (checked 2026-12-08). kit.zip sha256:
  ae6e93826f00ac845d295badf7376d83d4d392fb106247571e6959c7aed713a2
  (differs from kit.json bundle_sha256 88e39380… — that hash is not the zip file's;
  per-file digests all pass, so integrity is confirmed on the files themselves).
- harness/harness-src.tar.gz matches its .sha256 sidecar (d50546ca…).
- Location: build/kit-download/ — exclude from the repo.

## main.ts contract (resolved, matches research)
- main.ts does NOT generate game/. It copies game/ + screenshots/ beside it to
  $MAKEFUN_OUTPUT_DIR (default /output) and writes out/dossier.json via
  buildDossier() from vendor/makefun-game.ts (stdlib only, Node 22, no build step).
- vendor/makefun-game.ts (1,203 lines): exports buildDossier, readGameTree,
  classifyGamePath, htmlFacts, importMapOf, sourceImports, importOrder,
  canonicalJson, DossierError, caps constants. Scorer runs the same file byte-for-byte.
- Caps: game/ ≤ 993 entries / 48 MiB, index.html ≤ 1 MiB, screenshots ≤ 4 × 256 KiB,
  dossier text ≤ 160 KiB (text_max_bytes 163840 in starter main.ts).
- Starter main.ts / serve.ts / LICENSE copied VERBATIM (hashes match kit.json).

## Kit commands (verbatim from RULES.txt / starter header)
- Serve: `node serve.ts` → http://localhost:8080
- Build entry: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
- Check: `node cli/makefun.mjs check --kit . --repo <your repository> --transcripts transcripts.tar.gz`
- Bundle transcripts: `node cli/makefun.mjs bundle --repo <your repository> --system-prompt <file> --effort <level> --out transcripts.tar.gz --redact "<your full name>"`
- Submit: `node cli/makefun.mjs submit --competition best-soccer-game-20261207-1600 --source <your repository> --commit <sha> --title "<name>" --bundle transcripts.tar.gz --keypair wallet.json`
- Deadline: 2026-12-08T16:00:00Z (23:00 WIB). Blind rounds; final at deadline.

## Environment
- node v24.22.1, npm 10.9.4 (≥ 22.18 OK). three@0.187.0 + vite@8.4.2 installed,
  lockfile v3, 16 packages.
- Chromium: /opt/meta-chromium/chrome v158.0.8127.123. Headless screenshot does NOT
  work from exec: binary requires a Hatch WebGL domain policy
  (--hatch-webgl-allowed-domains-file + --hatch-webgl-allowed-domains-sha256).
  Policy format cracked: first line `hatch-webgl-allowed-domains-v1`, then one
  registrable domain per line, trailing newline (validate with
  --hatch-validate-webgl-allowed-domains --version). `localhost` is rejected as
  non-registrable; `example.com` validates. With the policy the browser starts,
  but --screenshot/--dump-dom still exit 0 with no output file — even for
  about:blank. Screenshots must come from the live browser (parent) or Playwright.

## Exit checks (actual outputs)
- `npm run build`: OK. game/index.html (1.21 kB) + game/assets/index-*.js (1.18 MB,
  three bundled, minify off). Note: vite root must be 'src' or the built page
  lands at game/src/index.html; base './' for relative asset paths.
- `MAKEFUN_OUTPUT_DIR=out node main.ts`: exit 1, out/game/ copied correctly,
  dossier refused ONLY for `screenshots/ holds no image` (expected at A0).
- /tmp re-run with the kit's starter screenshots (test fixtures only, NOT committed):
  exit 0, out/dossier.json written, schema makefun/dossier/v1. Dossier path proven.
- `node --check` on built bundle: OK. game/index.html has zero external refs.
  serve.ts HTTP 200 for / and for the asset.
- NOT verified: page rendering / console errors in a real browser (headless broken, see above).

## BLOCKER — GitHub repo not created
- GitHub connected as ydnewjir (id 354265877, 0 public repos), `pitch-zero` name free.
- `create_repository` → 403 `POST https://api.github.com/user/repos: Resource not
  accessible by integration`. The meta-muse-ai GitHub App is not installed on any
  repository for this account (install URL: https://github.com/apps/meta-muse-ai/installations/new).
  App tokens cannot create personal-account repos anyway; the user (or parent via
  browser) must create `pitch-zero` (public, MIT) on github.com/ydnewjir, then
  install the app on it, then push.
- Nothing pushed. Scaffold is ready at ~/workspace/your_files/pitch-zero/build/.
  Push manifest (exclude kit-download/, node_modules/, out/, screenshots/ until
  real shots exist): .gitignore, LICENSE, README.md, main.ts, serve.ts,
  package.json, package-lock.json, vite.config.ts, src/index.html, src/main.js,
  vendor/makefun-game.ts, game/index.html, game/assets/index-DoL1Vu4Z.js.
