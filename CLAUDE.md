# Drawn — project context (memory database)

This file is `CLAUDE.md` on purpose: Claude Code loads it automatically at the start of every session, so it is the project's memory.

## Working agreements (read first)

1. **Document every edit here.** After any change (code, config, CI, decisions), update the relevant section above and add a line to the **Changelog** at the bottom, in the same commit as the change.
2. **Commits follow Conventional Commits** (the Commitizen format): `type(scope): subject`, imperative, lower-case, no trailing period, subject under 72 characters. Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Scopes seen here: `wheel`, `reel`, `winner`, `dock`, `audio`, `mobile`, `electron`, `ci`, `docs`. A breaking change adds `!` or a `BREAKING CHANGE:` footer. Example: `feat(winner): confirm before keeping the winner`.
3. Commits end with the attribution trailer given by the harness (`Co-Authored-By: …`).
4. **Work on dev branches first** (user's standing instruction, 2026-12-23). Shared/website changes go on `dev`; macOS-only changes on `dev-macos`; Windows-only on `dev-windows`. When CI is green and the user is happy, merge into the stable branch (`dev`→`main`, `dev-macos`→`desktop-macos`, `dev-windows`→`desktop-windows`). Never commit feature work straight to a stable branch.
5. After `main` changes, merge `main` into `dev-macos` and `dev-windows` (then those into the stable desktop branches). Do not touch `.env`. Never `git add -A` without checking `git status` for `release/` and `package-lock.json` noise.

Written at the end of the original build conversation so a fresh session can pick up where it stopped. Facts here were true on 2026-12-22. Verify against the code before relying on details.

## What this is

**Drawn** is a raffle / spin-the-wheel app. Users keep an entry list (up to 10k+ entries) and pick a random winner shown on one of three stages: **wheel**, **vertical carousel** (3D "drum") or **horizontal carousel**. It is built with React 19, Vite 8 and Tailwind CSS v4 (`@theme` tokens in `src/index.css`) and the font `@fontsource-variable/inter-tight`. There are no router, backend or UI libraries. Desktop builds wrap it in Electron.

- Repo: `github.com/ivanleopoldo/drawn` (private). Local path: `/Users/milk/Developer/Apps/app`.
- The project was designed and previewed in **Gui**, a design tool with a live hot-reloading preview. **Never start or stop the dev server**: Gui runs it. Use the Gui preview tools (`mcp__gui__preview_*`) to check changes. Screenshots often lag by a frame, so take a second one before concluding something is broken.
- The user's preferred workflow: small, targeted changes. When done, reply in 1–2 sentences. The user often selects elements in the preview and gives short design feedback.

## Branches

| Branch | Purpose |
| --- | --- |
| `main` | **The website** (the web app; the source of truth for all shared app code) plus `.gitignore`, `.env.example`, `.claude/settings.json` and this file. Web changes land here first, then get merged into the desktop branches. |
| `desktop-macos` | Electron wrapper. electron-builder builds `.dmg` (arm64 and x64). CI workflow `.github/workflows/build-macos.yml`. |
| `dev`, `dev-macos`, `dev-windows` | Integration branches for the website, macOS and Windows. CI runs on them; merge into `main` / `desktop-macos` / `desktop-windows` when green. |
| `desktop-windows` | Electron wrapper. electron-builder builds an NSIS `.exe` installer (x64). CI workflow `.github/workflows/build-windows.yml`. |

- Both desktop branches share `electron/main.js`, `build/icon.png` (1024px, made from `public/favicon.svg`) and `vite.config.js` with `base: './'` (needed for `file://`).
- `desktop:dist` is `vite build && electron-builder … --publish never`. `--publish never` is required: without it CI fails with "GitHub Personal Access Token is not set".
- The macOS build is **unsigned and not notarized** (`CSC_IDENTITY_AUTO_DISCOVERY=false`). Gatekeeper warnings are expected. The Windows MSI is unsigned too.
- Builds run **only in GitHub Actions** (the user asked for CI/CD, not local builds). The workflows upload the installers as artifacts: `Drawn-macos-dmg` and `Drawn-windows-msi`. The MSI cannot be built on macOS (it needs Windows or Wine).
- Last known state: the latest CI runs on both desktop branches passed. Nobody has installed or opened the artifacts yet.
- Branches were synced from `main` by merging. `.gitignore` conflicts were resolved by hand. The desktop branches add `release` to `.gitignore`.
- `package-lock.json` sometimes shows as modified locally after running electron-builder. It is noise, so discard it with `git checkout -- package-lock.json` before switching branches.

## GitHub MCP and secrets

- The GitHub MCP server is registered in the local Claude config for this project: `claude mcp add --transport http github https://api.githubcopilot.com/mcp/ --header 'Authorization: Bearer ${GITHUB_PERSONAL_ACCESS_TOKEN}'`. It reads the token from the environment variable. The token is **never stored in config**.
- The token lives in a gitignored `.env`. The committed `.env.example` documents it. Claude Code does not load `.env` by itself, so launch it from a shell that has loaded it: `set -a; source .env; set +a; claude`, or use `direnv`.
- `.claude/settings.json` (committed) denies Claude's Read and Edit on `.env` and `.env.*`. It also denies `cat`, `grep` and `source` on them. **Do not read or edit `.env`.**
- `gh` CLI is logged in as `ivanleopoldo`. It was used for repo creation, pushes and `gh run` checks while the MCP had no token.
- The user's email must not be put into outside services.
- Status at the end of the session: the GitHub MCP showed "failed to connect" because the token env var was missing from that session. The user said the token is now set, so restart Claude Code from a shell that has it and run `/mcp` to confirm.

## Source layout (`src/`)

- `main.tsx`: entry.
- `App.tsx`: almost all UI and state. It holds the stage layout, bottom dock, entries drawer, winner reveal, help popover, swipe hook and icons.
- `Wheel.tsx`: canvas wheel.
- `Reel.tsx`: vertical drum and horizontal carousel.
- `Celebration.tsx`: canvas confetti, fireworks and balloons. It takes an `fx` prop for sounds.
- `Logo.tsx`: `LogoMark` and `Wordmark`.
- `lib.ts`: helpers and audio (typed). `types.ts`: shared `Mode`, `StageHandle`, `WinnerRecord`, `Swipe`.
- `index.css`: tokens and animations.
- `public/`: `favicon.svg`, `logo.svg`, `logo-on-dark.svg`.

### Key design and technical decisions

- **Winner is chosen before the animation** with `crypto.getRandomValues` rejection sampling (`secureRandomInt`). The animation only lands on it.
- **Wheel:** the canvas is painted once and a spin is a CSS rotate driven by an rAF `animate()` helper with an abort signal. Very large lists are drawn as visual "bands" to avoid moiré. Labels draw when the font is at least 9px. The palette is a neutral two-tone (graphite, cream, a slightly different cream for the odd last slice). **Only the winning slice is orange**, so orange doesn't overpower the wheel.
- **Vertical carousel:** a virtualised 3D drum. The centre is largest (max ~80px font). Neighbours shrink, fade and blur by cos θ. Selection band with side markers.
- **Horizontal carousel:** virtualised cards. The name is bigger and on one line. Card width scales with the container (clamped 220–360).
- **No scrolling anywhere.** `html, body { overflow: hidden }`. There are no wheel/scroll handlers on the stages.
- **Cancel:** Esc or the Stop button (or tapping the stage on touch). A cancelled spin brakes and settles, and it must not read as a winner. Resting states: "Ready to draw", and "Draw cancelled" (auto-fades after ~3s, 3600 ms timer).
- **State** is persisted in localStorage: `drawn:entries`, `drawn:mode`, `drawn:sound`, `drawn:volume`, `drawn:history`.
- **Accent** is orange `#ff5a1f`, with dark text on it (`--color-on-accent`). A purple accent was tried and reverted at the user's request.
- **Large lists:** a hint appears above 250 entries in wheel mode, suggesting a carousel.

### Features added over the conversation

1. Full-screen stage, minimal floating bottom dock (entries, three mode buttons, sound, help, Spin). There is no sidebar and no top bar. A wordmark with the entry count sits top-left.
2. Entries drawer (slide-over, expandable to a **fullscreen editor**). It has tools: Shuffle, Sort, Remove duplicates, Import (txt/csv, first column), Sample 10k, Clear. It also lists winners (history).
3. Empty state ("Add your entries" with Add entries / Import file / Try a sample list).
4. Winner reveal:
   - **Huge winner name** with a glow that pulses.
   - A "Winner · Draw N" badge, and "Ticket #N of M".
   - A fireworks, confetti and balloons celebration.
   - **Buttons:** "Remove & draw again" (primary, autofocused, Space), "Keep & draw again", and "Close" (Esc).
   - **"Keep & draw again" opens a confirmation dialog** ("Keep X in the list?"). Esc cancels the dialog only.
   - The hint line says Space removes the winner from the list. Key labels look like real keycaps.
5. **Sounds** (synthesised in `lib.js`, no audio files):
   - Spin ticks via `createTicker`.
   - Celebration effects via `createFx`: a fanfare on reveal, pop on confetti, whoosh on rockets, and boom plus crackle on fireworks.
   - A **master volume** (`audio.volume`) with a slider popover on the dock's sound button. Hover or focus it on desktop. Tapping it on touch opens the popover. The `M` key mutes.
6. **Keyboard** (desktop): Space or Enter spins, Esc cancels or closes, `E` opens the editor, `M` mutes, `?` or `H` opens help, `1`/`2`/`3` switch modes. Hover tooltips show the keys (hidden on touch).
7. **Mobile responsive** (checked at 390×844):
   - The dock fits with side margins and a safe-area bottom.
   - The help button and Space badge are hidden on phones.
   - Winner buttons stack full width.
   - Keycap badges are hidden on coarse pointers (`pointer-coarse:`).
8. **Touch gestures** replace shortcuts on touch:
   - Swipe up on the stage spins.
   - Tapping during a spin cancels it.
   - On the winner screen, swipe up means "Remove & draw again" and swipe down means close.
   - Swiping down on the entries drawer header closes it.
   - **Left/right swipe to change mode was tried and removed.**
   - Gesture hint text on the winner screen was removed as redundant with the buttons. The ready and cancelled screens still say "swipe up to spin".
9. Logo: a lowercase "d" built from a wheel disc, with an orange winning slice.
10. **Removed on purpose** (the user asked): the winner underline bar, the rotating light rays and the screen flash on reveal ("too bright"), and the shortcuts footnote about `crypto.getRandomValues`.

## User preferences seen in this project

- Minimal, uncluttered UI. Reacts quickly to anything "too big", "annoying", "redundant" or "too bright", and asks for simplification.
- Wants the winner to feel prominent, but not blinding.
- Keycap-styled `kbd` for every key label that is not inside a button.
- Wants a good touch experience instead of keyboard-oriented copy on mobile.
- Wants builds to happen in CI, not locally.

## Gotchas for the Gui preview

- `preview_navigate` takes `path`, not `url`.
- Spin button selector: `button.ml-0\.5`. Pressing `Space` through `preview_press` works for spinning on desktop.
- After CSS or `Reel.tsx` edits HMR sometimes needs `preview_reload`.
- A spin takes about 7s before `[role=dialog]` (the winner reveal) appears.
- Auto mode's BSD `sed` needs `sed -i ''`. For multi-line edits prefer Python or the Edit tool.

## Open items / ideas

- Confirm the GitHub MCP connects after restarting Claude Code with the token set.
- Install and smoke-test the CI-built DMG and MSI. Consider code signing and notarization, and an app icon at 512px+ for `.icns` quality.
- Not yet verified on mobile: the vertical drum, the fullscreen editor, very narrow widths (~320px) and landscape.
- Possible follow-up: auto-update. Releasing: merge `main` into both desktop branches, then `git tag vX.Y.Z && git push origin vX.Y.Z` on `main`.

## Changelog

Newest first. One line per change: date, Conventional Commit type/scope, what and why.

- 2026-12-23 — `chore`: bump version to 0.3.1 (release v0.3.1, a no-change release used to test the self-updater from an installed 0.3.0). Branch merges for releases are done in separate worktrees (`../drawn-mac`, `../drawn-win`) so the Gui preview folder never switches branches.
- 2026-12-23 — `chore`: bump version to 0.3.0 (release v0.3.0: first release with the self-updater, NSIS installer for Windows, README images, MIT license). Installs of 0.2.0 must be replaced by hand; to prove updating works, release a later version (e.g. 0.3.1) and watch an installed 0.3.0 offer it.
- 2026-12-23 — `feat(electron)`: after "Later" on the update pill, the help button shows a small orange dot (and an aria-label note) while that update is still waiting; it disappears once the user updates. `useUpdates()` now runs once in `App` and is passed to `UpdateBanner`, `HelpPopover`/`UpdatesSection`; the dismissed version lives in `App` too.
- 2026-12-23 — `feat(electron)`: an in-app prompt when a new version is found: `UpdateBanner` (`App.tsx`, top centre, desktop only) says "Version X is available. Update now?" with Update / Later; after Update it shows download progress, then "Version X is ready." with Restart / Later. Automatic background downloads stay quiet until ready. "Later" hides the banner for that version until the next launch. Removed the "Updates only run in the installed app" subtext in dev builds. Shared `useUpdates()` hook feeds both the banner and the help-popover section.
- 2026-12-23 — `feat(electron)`: the Updates section now also shows in unpackaged desktop runs (`npm run desktop`) with status `dev` ("Development build · vX", "Updates only run in the installed app."): the mode can be chosen and is saved, but no check, download or install ever happens. The web still shows nothing. `electron/updater.js` `get()` no longer returns null.
- 2026-12-23 — `docs`: README images now cover only what defines the app: purpose (`mockups/01-wheel`), how it works (`store/01-fair`, `mockups/04-entries`), how it looks (`mockups/02-carousels`, `store/02-celebrate`, `mockups/05-mobile`) and privacy (new `store/03-privacy`, scene 8). Removed the off-topic store images (scale, keyboard, touch, updates) and their scenes; `mockup.html` scenes are now 1–5 (`docs/mockups/`) and 6–8 (`docs/store/`). Rule from the user: only make images for purpose, how it works, how it looks and privacy.
- 2026-12-23 — `feat(electron)`: self-update. Desktop apps use `electron-updater` against GitHub Releases (the repo must be public for this to work). User choice, stored in `userData/settings.json`: `auto` (default; checks 10 s after launch and every 6 h, downloads in the background, installs on quit) or `off` (never checks on its own; manual Check now → Download → Restart still works). UI: an "Updates" section in the `?` help popover (`UpdatesSection` in `App.tsx`, renders nothing on the web) talking to `window.drawnDesktop.updates` (preload bridge, types in `src/types.ts`; `electron/updater.js` on the desktop branches). macOS now also builds a zip (required by the updater); Windows switched from MSI to NSIS (`.exe`), because electron-updater cannot update MSI. `release.yml` uploads `*.zip`/`latest-mac.yml`/`latest.yml`/`*.blockmap` too. Unpackaged dev runs show status `dev` and never check. Existing 0.2.0 installs have no updater: they must install the first updater release by hand.
- 2026-12-23 — `docs`: added an MIT `LICENSE` (copyright 2026 ivanleopoldo), a license badge and README section; `package.json` now has `"license": "MIT"`.
- 2026-12-23 — `docs`: five App Store style feature images in `docs/store/` (fair, scale, celebrate, keyboard, touch), generated by scenes 6–10 of `docs/mockups/mockup.html` (new `chips` row under the subhead). Still 1600×1251 PNGs: real App Store sizes (e.g. Mac 2880×1800, iPhone 6.9" 1320×2868) would need a different capture viewport.
- 2026-12-23 — `fix(docs)`: `mockup.html?restore=1` no longer ends with a deliberate `throw` (it showed as an uncaught console error); it skips the scene builder instead.
- 2026-12-23 — `docs`: added a README (logo, tagline, badges, tour, features, shortcuts, build from source, release flow) and five Apple-HIG style mockups in `docs/mockups/` (`01-wheel` … `05-mobile`, 1600×1251 PNG). They are rendered from the live app by `docs/mockups/mockup.html?scene=N` (macOS/iPhone frames, synthetic key presses, `freezeAfter()` freezes rAF for a deterministic mid-spin shot; `?restore=1` restores the preview's localStorage). Screenshots in Gui lag a frame or two: wait, then shoot twice.
- 2026-12-23 — `ci`: desktop installers are now built only when the commit message (or PR title) contains `[build]`, or on manual `workflow_dispatch`. Lint/typecheck/tests (`check` job, ubuntu, Electron binary download skipped) always run. Releases (`v*` tags) still always build. Example: `feat(wheel): faster spin [build]`. The website CI is unchanged (its build is a few seconds and doubles as a check).
- 2026-12-23 — `chore`: bump version to 0.2.0 (release v0.2.0: performance fixes, TypeScript, ESLint, long-entry winner fix, custom desktop title bar, signed + notarized DMG).
- 2026-12-23 — `docs`: working agreement: do all new work on the dev branches and merge into the stable branches afterwards.
- 2026-12-23 — `style(electron)`: more space between the macOS traffic lights and the wordmark (`--inset-left` 5.5rem → 7rem).
- 2026-12-23 — `feat(electron)`: custom title bar so the desktop app blends into the design. The window is frameless (`titleBarStyle: 'hidden'`): macOS keeps inset traffic lights, Windows uses a themed `titleBarOverlay`. `electron/preload.cjs` sets `data-desktop` (platform) and `data-fullscreen` on `<html>`; CSS (end of `index.css`) makes the top 2.75rem a drag strip, `no-drag` for controls, shifts the wordmark right of the traffic lights (`--inset-left`) and the entries drawer below the Windows caption buttons (`--titlebar-h`). Colours follow the OS light/dark theme. No effect on the website.
- 2026-12-23 — `ci`: added a dev branch per platform: `dev` (website), `dev-macos`, `dev-windows`. Pushes and PRs on them run the same CI (lint, typecheck, test, build); releases still only come from `v*` tags and build from `desktop-macos`/`desktop-windows`. Flow: work on a dev branch, then merge into its stable branch (`dev`→`main`, `dev-macos`→`desktop-macos`, `dev-windows`→`desktop-windows`).
- 2026-12-23 — `chore`: `release` (electron-builder output, GBs of installers) is now gitignored on `main` too. A `git add -A` had staged it; the unpushed commits were rewritten to drop it (GitHub rejects files over 100 MB). Never `git add -A` blindly: check `git status` for `release/` first.
- 2026-12-23 — `chore`: added ESLint 9 flat config (`eslint.config.js`: eslint recommended, typescript-eslint, jsx-a11y, react-hooks `rules-of-hooks` + `exhaustive-deps`; `consistent-type-imports` and `no-non-null-assertion` on) and `npm run lint`, run in CI before typecheck. Pinned TypeScript to ~6.0 and ESLint to ^9 because typescript-eslint does not support TS 7 yet and jsx-a11y does not support ESLint 10. `jsx-a11y/no-autofocus` is off on purpose (dialogs focus their primary action). The React Compiler-style react-hooks rules are not enabled: the app relies on mutable refs during render in a few places.
- 2026-12-23 — `fix(winner)`: very long entries no longer overflow the reveal. The winner name scales by length (`winnerSize`: 9rem max for short names, down to 1.875rem for 70+ chars, was up to 16rem), is clamped to 4 lines with the full text in `title`, wraps anywhere, and the content column scrolls internally as a last resort. The Keep dialog clamps the name; the "Space removes the winner…" hint no longer repeats the name (redundant).
- 2026-12-23 — `refactor`: converted the app to TypeScript (`.tsx`/`.ts`, `tsconfig.json` with `strict` and `noUncheckedIndexedAccess`). Added `npm run typecheck` (`tsc --noEmit`); `npm run build` now typechecks first; CI runs typecheck before tests on all three pipelines. Added `src/types.ts`. No behaviour change. Merging `main` into the desktop branches carries the renames (`electron/main.js` stays JS).
- 2026-12-23 — `perf`: measured with the `#perf` meter that the winner reveal dropped a ~50 ms frame (39 fps) while spinning was a steady 60 fps. Removed the `filter: blur(12px)` from the `winner` keyframes and shrank the winner name's text-shadow from 90px to 28px (the radial glow behind it carries the look); the 8-second peak after reveal is now 18 ms. Meter also shows the 8s peak.
- 2026-12-23 — `perf`: added a dev-only frame meter (`#perf` in the URL; on desktop `DRAWN_PERF=1 npm run desktop`) showing fps and worst frame time. `blur-0` on the stage wrapper replaced by `blur-none` (it had no effect in Tailwind v4, so this was not the lag cause).
- 2026-12-23 — `perf`: removed full-screen `backdrop-blur` (winner overlay, dock, popovers, dialogs) and the infinite `breathe` text-shadow animation; wheel canvas now rotates on its own compositor layer with the shadow on a static sibling (no per-frame rounded clip); Reel edge fades are overlays instead of `mask-image`, the whole-layer velocity blur is gone and per-item drum blur is integer-quantised and capped at 10px; Celebration canvas DPR capped at 1.5. Electron (desktop branches): GPU rasterization/zero-copy/ignore-gpu-blocklist switches and `backgroundThrottling: false`. Hardware acceleration was already on by default in Electron.
- 2026-12-23 — `chore`: ignore `*.p12` so exported signing certificates are never committed.
- 2026-12-23 — `build`: set `package.json` version to 0.1.1 so installer filenames match the release tag. Signed + notarized macOS build verified in CI (Developer ID Application, notarization successful).
- 2026-12-23 — `ci(electron)`: macOS builds in `release.yml` and `build-macos.yml` sign and notarize when repo secrets `MAC_CERT_P12` (base64 Developer ID Application .p12), `MAC_CERT_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` exist (electron-builder `CSC_LINK`/`CSC_KEY_PASSWORD` + `-c.mac.notarize=true`); otherwise they fall back to an unsigned DMG with a warning. Release job verifies with codesign/spctl. The first v0.1.0 release was deleted because its unsigned DMG was reported as corrupted.
- 2026-12-23 — `ci`: added release workflow (`.github/workflows/release.yml`). Pushing a `v*` tag creates a draft GitHub Release whose notes come from `scripts/release-notes.sh` (Conventional Commits since the previous tag, grouped by type), builds the DMG from `desktop-macos` and the MSI from `desktop-windows`, attaches them, then publishes. Merge `main` into both desktop branches before tagging.
- 2026-12-23 — `ci`: added website CI (`.github/workflows/ci-web.yml`: `npm ci`, `npm test`, `npm run build`, uploads `Drawn-website` artifact) on pushes/PRs to `main`. Added vitest (`npm test`, `src/lib.test.js`). Desktop workflows now also run `npm test` and trigger on PRs. No deploy step yet (no hosting chosen).
- 2026-12-22 — `style(dock)`: the separator dot in the top-left header is its own element, with equal spacing on both sides (`gap-2.5`, `-ml-0.5` on the count to offset the wordmark's negative tracking).
- 2026-12-22 — `fix(dock)`: top-left wordmark and the "· N entries" label now share a text baseline (`items-baseline`, removed the `mt-0.5` nudge in `App.tsx`).
- 2026-12-22 — `docs`: documented that `main` is the website as well as the base for the desktop branches. No hosting or deploy workflow exists yet for the website.
- 2026-12-22 — `docs`: renamed `context.md` to `CLAUDE.md` (auto-loaded by Claude Code); added working agreements (document every edit, Conventional Commits).
- 2026-12-22 — `docs`: added the project memory file.
- 2026-12-22 — `ci(electron)`: added `--publish never` to `desktop:dist` so CI stops failing on a missing GitHub token.
- 2026-12-22 — `chore`: ignored `.env`, committed `.env.example`, and denied Claude access to `.env*` in `.claude/settings.json`.
- 2026-12-22 — `ci`: added GitHub Actions workflows that build the macOS DMG and the Windows MSI on pushes to the desktop branches.
- 2026-12-22 — `build(electron)`: wrapped the app in Electron with electron-builder (`desktop-macos` for DMG, `desktop-windows` for MSI).
- 2026-12-22 — `chore`: first commit and private GitHub repo `ivanleopoldo/drawn`.
- Earlier (before the repo existed, one long design session): features 1–10 listed above, in order: dock layout, drawer and fullscreen editor, empty state, winner reveal, sounds and volume, mobile layout, touch gestures, logo, and the removals.

Note: the first five commits in git history predate this rule and are **not** in Conventional Commits format (for example "Add Drawn: raffle…", "Convert to Electron…", "Merge main…"). History was not rewritten.
