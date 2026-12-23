<p align="center">
  <img src="public/logo.svg" alt="Drawn" width="96" height="96" />
</p>

<h1 align="center">Drawn</h1>

<p align="center">
  <strong>Pick a winner. Beautifully.</strong><br />
  A fast, fair and good-looking raffle app: spin a wheel, a drum or a card carousel, on your Mac, your PC and the web.
</p>

<p align="center">
  <a href="https://github.com/ivanleopoldo/drawn/actions/workflows/ci-web.yml"><img alt="CI" src="https://github.com/ivanleopoldo/drawn/actions/workflows/ci-web.yml/badge.svg" /></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-green" />
  <img alt="Version" src="https://img.shields.io/badge/version-0.2.0-ff5a1f" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" />
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-06b6d4?logo=tailwindcss&logoColor=white" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-macOS%20%7C%20Windows-47848f?logo=electron&logoColor=white" />
</p>

<p align="center">
  <img src="docs/mockups/01-wheel.png" alt="Drawn: the wheel mid-spin in a macOS window" width="860" />
</p>

## Why Drawn

Most raffle tools look like spreadsheets with a spinner. Drawn is built to feel like a native app: one calm screen, a floating dock, big type, and a winner moment that is worth projecting on a wall.

- **Fair by construction.** The winner is picked *before* the animation with `crypto.getRandomValues` and rejection sampling (no modulo bias). The animation only lands on the result.
- **Three stages.** Wheel, vertical drum or horizontal card carousel. Same draw, different drama.
- **Built for big lists.** Tens of thousands of entries stay smooth: the drum and cards are virtualised and the wheel draws very large lists as bands.
- **Made for the room.** A huge winner name, fireworks, confetti, balloons and a synthesised fanfare. No audio files, no network.
- **Private.** Everything stays on your device in `localStorage`. There is no backend.

## Tour

### What it is

Drawn is a raffle and giveaway picker. Paste your entries, press Space, and one name comes out, with a reveal worth showing a room.

<p align="center">
  <img src="docs/mockups/01-wheel.png" alt="Pick a winner. Beautifully." width="760" />
</p>

### How it works

<table>
  <tr>
    <td width="50%"><img src="docs/store/01-fair.png" alt="Every name gets a fair shot" /></td>
    <td width="50%"><img src="docs/mockups/04-entries.png" alt="Paste. Import. Draw." /></td>
  </tr>
  <tr>
    <td align="center"><b>Fair by design</b><br />The winner is chosen first with secure randomness. The animation only lands on it.</td>
    <td align="center"><b>Paste. Import. Draw.</b><br />One name per line, up to 10k and beyond, with a log of every winner.</td>
  </tr>
</table>

### How it looks

<table>
  <tr>
    <td width="50%"><img src="docs/mockups/02-carousels.png" alt="Three ways to spin" /></td>
    <td width="50%"><img src="docs/store/02-celebrate.png" alt="Winners deserve a moment" /></td>
  </tr>
  <tr>
    <td align="center"><b>Three ways to spin</b><br />Wheel, vertical drum or card carousel.</td>
    <td align="center"><b>Winners deserve a moment</b><br />A huge name, fireworks, confetti and a fanfare.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/mockups/05-mobile.png" alt="Draw anywhere" /></td>
    <td width="50%"><img src="docs/store/03-privacy.png" alt="Your list stays yours" /></td>
  </tr>
  <tr>
    <td align="center"><b>Draw anywhere</b><br />Swipe up to spin, tap to stop. Made for touch too.</td>
    <td align="center"><b>Private by design</b><br />No account, no servers. Entries and winners stay on your device.</td>
  </tr>
</table>

> The images are rendered from the real app by `docs/mockups/mockup.html`. See [Regenerating the images](#regenerating-the-images).

## Features

- Wheel, vertical drum and horizontal carousel stages, switchable at any time
- Entries drawer and fullscreen editor: shuffle, sort, remove duplicates, import `.txt` / `.csv`, 10k sample list
- Repeat a name to give it extra tickets
- Winner reveal with "Remove & draw again", "Keep & draw again" (with confirmation) and "Close"
- Winners history, persisted between sessions
- Synthesised sound effects with a master volume (ticks, fanfare, pops, fireworks)
- Keyboard first on desktop, gesture first on touch
- Responsive down to phones; safe-area aware
- Desktop apps for macOS (signed and notarized) and Windows, with a custom title bar

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` / `Enter` | Spin, or remove the winner and draw again |
| `Esc` | Cancel a spin, close the winner or a dialog |
| `E` | Open the entries editor |
| `M` | Mute / unmute |
| `1` `2` `3` | Wheel / vertical drum / horizontal carousel |
| `?` or `H` | Help |

### Touch gestures

Swipe up on the stage to spin, tap during a spin to cancel. On the winner screen, swipe up removes the winner and draws again, swipe down closes. Swipe down on the entries drawer header to close it.

### Updates

The desktop apps update themselves through GitHub Releases (`electron-updater`). Press `?` and use the **Updates** section to choose **Automatic** (checks at launch and every 6 hours, downloads in the background, installs when you quit) or **Off** (Drawn never checks on its own; **Check now** still works). The web version needs no updater.

## Download

Installers are attached to every [GitHub Release](https://github.com/ivanleopoldo/drawn/releases):

| Platform | File | Notes |
| --- | --- | --- |
| macOS (Apple Silicon) | `Drawn-<version>-arm64.dmg` | Signed and notarized |
| macOS (Intel) | `Drawn-<version>-x64.dmg` | Signed and notarized |
| Windows (x64) | `Drawn-<version>-x64.exe` | NSIS installer. Not code signed: SmartScreen may warn |

## Build from source

### Requirements

- Node.js `^20.19.0` or `>=22.12.0`
- npm 10+

### Run the website locally

```bash
git clone https://github.com/ivanleopoldo/drawn.git
cd drawn
npm ci
npm run dev        # http://localhost:5173
```

### Production build

```bash
npm run build      # typecheck, then Vite build into dist/
npm run preview    # serve dist/ locally
```

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | `tsc --noEmit`, then `vite build` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Strict TypeScript check (`strict`, `noUncheckedIndexedAccess`) |
| `npm run lint` | ESLint 9 (typescript-eslint, jsx-a11y, react-hooks) |
| `npm test` | Vitest |

### Desktop apps (Electron)

The Electron wrapper lives on the platform branches, not on `main`:

| Branch | Output |
| --- | --- |
| `desktop-macos` | `.dmg` (arm64 and x64) |
| `desktop-windows` | `.exe` NSIS installer (x64) |

```bash
git switch desktop-macos          # or desktop-windows
npm ci
npm run desktop                   # run the app in a dev window
npm run desktop:dist              # build the installer into release/ (needs macOS or Windows)
```

Installers are normally built in CI, not locally. An unsigned local build works for testing; set `CSC_IDENTITY_AUTO_DISCOVERY=false` to skip signing.

## Project layout

```text
src/
  App.tsx          stage layout, dock, entries drawer, winner reveal, gestures
  Wheel.tsx        canvas wheel (painted once, spun with a CSS rotation)
  Reel.tsx         virtualised vertical drum and horizontal carousel
  Celebration.tsx  canvas fireworks, confetti and balloons
  Logo.tsx         logo mark and wordmark
  lib.ts           helpers, secure random, synthesised audio
  types.ts         shared types
  index.css        Tailwind v4 tokens and animations
public/            logo and favicon
docs/mockups/      README images and their generator
```

Stack: React 19, Vite 8, Tailwind CSS v4, TypeScript, and `@fontsource-variable/inter-tight`. There is no router, backend or UI library.

## Development workflow

- Work on a dev branch first: `dev` (website), `dev-macos`, `dev-windows`.
- When CI is green, merge into the stable branch: `dev` → `main`, `dev-macos` → `desktop-macos`, `dev-windows` → `desktop-windows`. After `main` changes, merge it into both desktop branches.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat(winner): confirm before keeping the winner`).
- CI runs lint, typecheck, tests and the build on every push and pull request. Desktop installers are only built when the commit message or PR title contains `[build]`, or on a manual run.

### Releasing

1. Merge `main` into `desktop-macos` and `desktop-windows`.
2. Bump the version, then tag on `main`: `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. The release workflow drafts a GitHub Release with a changelog generated from the Conventional Commits since the previous tag, builds the DMGs and the MSI, attaches them and publishes.

macOS builds are signed and notarized when these repository secrets exist: `MAC_CERT_P12` (base64 Developer ID Application certificate), `MAC_CERT_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Without them the workflow falls back to an unsigned DMG.

### Regenerating the images

With the dev server running, open `/docs/mockups/mockup.html?scene=N` (1 to 5 are the `docs/mockups/` images, 6 to 8 the `docs/store/` images) and capture the page at 1120 × 876 (@2x). The page embeds the live app in macOS and iPhone frames and drives it with synthetic key presses. Open `?restore=1` afterwards to restore the browser's saved entries and settings.

## License

Released under the [MIT License](LICENSE).
