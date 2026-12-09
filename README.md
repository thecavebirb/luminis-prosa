<p align="center">
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="84" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/board-icon.png" alt="Luminis Board icon" width="84" />
</p>

<h1 align="center">Luminis Suite</h1>

<p align="center">
  <strong>Free, open-source, offline desktop suite for screenwriting, novel writing, comic scripting, and vector storyboarding.</strong><br />
  Built with Tauri v2, React 19, TypeScript, and Rust.
</p>

<p align="center">
  <a href="https://github.com/thecavebirb/luminis-suite/releases?q=prosa-v">
    <img src="https://img.shields.io/github/v/release/thecavebirb/luminis-suite?filter=prosa-v*&label=Luminis%20Prosa&color=255851" alt="Luminis Prosa latest release" />
  </a>
  <a href="https://github.com/thecavebirb/luminis-suite/releases?q=board-v">
    <img src="https://img.shields.io/github/v/release/thecavebirb/luminis-suite?filter=board-v*&label=Luminis%20Board&color=c79a5b" alt="Luminis Board latest release" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-GPL--3.0-blue.svg" alt="GPL-3.0 License" />
  </a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-524d45.svg" alt="Windows, macOS, and Linux" />
</p>

<p align="center">
  <a href="https://thecavebirb.github.io/luminis-suite/">Website</a> ·
  <a href="https://github.com/thecavebirb/luminis-suite/releases">Download Releases</a> ·
  <a href="#apps">Apps</a> ·
  <a href="#luminis-prosa">Luminis Prosa</a> ·
  <a href="#luminis-board">Luminis Board</a> ·
  <a href="#frequently-asked-questions">FAQ</a> ·
  <a href="#development">Development</a>
</p>

---

## What is Luminis Suite?

**Luminis Suite** is a local-first creative production suite for writers, filmmakers, and storyboard artists. It includes two native desktop applications:

- **Luminis Prosa** — a plain-text writing studio for screenplays, stageplays, novels, short fiction, and comic/webtoon panel scripts (an offline, open-source alternative to Final Draft, Fade In, and Scrivener).
- **Luminis Board** — a vector storyboard and animatics studio with SVG layers, 2D camera keyframes, and OpenTimelineIO (`.otio`) timelines (an offline, open-source alternative to Storyboarder and Storyboard Pro).

Every project lives on disk in open, inspectable files (`.fountain`, `.md`, `.lboard`, `.otio`, `.svg`, `.json`) with zero accounts, zero telemetry, zero subscriptions, and no external office suite required for exports.

---

## Apps

| App | Purpose | Native Project Format | Supported Exports | Release Tag |
| :--- | :--- | :--- | :--- | :--- |
| [**Luminis Prosa**](#luminis-prosa) | Screenplay, novel, prose, and comic/webtoon script studio | `.fountain`, `.md` + `.luminis.json` sidecar | PDF, Final Draft (`.fdx`), Word (`.docx`), EPUB 3 (`.epub`), `.fountain`, `.md`, `.txt` | `prosa-v*` |
| [**Luminis Board**](#luminis-board) | Vector storyboard, animatic timeline, and camera studio | `.lboard` (Deflate archive: `timeline.otio` + SVG layers + assets) or unpacked OTIO folder | Storyboard PDF, H.264 MP4 + AAC audio, PNG / JPG panels (folder or ZIP) | `board-v*` |

---

## Why Luminis Suite?

- **Zero lock-in file ownership:** Manuscripts stay in plain-text `.fountain` and `.md` files. Storyboards store standard `timeline.otio` edit lists and lossless `.svg` layers inside a readable Deflate archive.
- **Native Rust export engine:** `crates/luminis-core` paginates and renders WGA screenplays, Trade 6×9 and Shunn novels, comic panel scripts, `.fdx`, `.docx`, and `.epub` files directly in Rust without LibreOffice, Microsoft Word, or an internet connection.
- **100% offline and private:** No cloud sync requirement, no user accounts, and no telemetry.
- **Cross-platform desktop apps:** Prebuilt native installers for Windows (`.exe`, `.msi`), macOS (universal `.dmg`), and Linux (`.AppImage`, `.deb`).
- **Unified design system:** Both apps share `packages/ui-tokens` with 14 Light and Dark palettes and signed Tauri v2 in-app updates.

---

## Luminis Prosa

<p>
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="28" align="absmiddle" />
  <strong>Plain-text writing studio for paginated screenplays, novels, and comic/webtoon panel scripts.</strong>
</p>

Your manuscripts stay in plain-text `.fountain` and `.md` files on disk, while optional project metadata (inline notes, Codex entries, boneyard cuts, snapshots, and revision state) lives in a human-readable `.luminis.json` sidecar beside the file.

### Writing Modes & Tools
- **Scripts (`.fountain`):** Screenplay (WGA Courier Prime 12pt), Stageplay, Multi-Cam Sitcom, and Audio Drama.
- **Prose (`.md`):** Novel (Trade Book 6×9, Shunn Standard Manuscript, or Pageless Flow), Short Story, and Web Novel.
- **Sequential Art (`.md`):** Print Comic and Webtoon panel scripts on paginated Courier pages (Kenny Porter / Dark Horse layout) with auto-numbered pages, episodes, and panels, `Tab` element cycling (`Panel`, `Character`, `Dialogue`, `Caption`, `SFX`), and character autocomplete.
- **Three Views:** Paginated **Page** view, **Index Cards** / plot grid, and **Title Page / Cover Editor**.
- **Revision & Reference:** Cursor-anchored **Notes**, **Cuts** (boneyard), **Codex** with automatic scene backlinks, **Snapshots** with redline diffs, **Revision Mode** with locked A-pages and colored draft sets, **Split Reference Pane**, **Character Isolation**, writing sprint timer, and session word-count goals.
- **Keyboard-first workflow:** `Tab` / `Shift+Tab` and `Enter` element cycling, `Mod+1..0` element shortcuts, `Mod+K` command palette, `Mod+F` find/replace, `Mod+Shift+X` cut-to-boneyard, and character/slugline autocomplete.

### Prosa Export Formats
Rendered natively in Rust (`crates/luminis-core`):

| Manuscript Type | Export Formats |
| :--- | :--- |
| **Screenplay / Scripts** | Industry PDF (Courier Prime 12pt, WGA margins, optional watermark & scene numbers), Final Draft (`.fdx`), Word (`.docx`), Fountain (`.fountain`) |
| **Novel / Prose** | Print / Manuscript PDF (Trade 6×9 Book or Shunn Manuscript), EPUB 3 (`.epub` with cover & chapter navigation), Word (`.docx`), Markdown (`.md`) |
| **Comic / Webtoon** | Panel Script PDF (Courier Prime 12pt, Porter / Dark Horse comic & webtoon layout), Formatted Panel Script (`.txt`), Source Markdown (`.md` with YAML frontmatter) |

### Prosa Screenshots

#### Paginated Screenplay Studio (Default Light)
![Luminis Prosa paginated Fountain screenplay editor in Default Light theme](docs/screenshots/screenplay-editor.png)

#### Long-Form Novel & Prose Editor (Default Dark)
![Luminis Prosa long-form novel and prose editor in Default Dark theme](docs/screenshots/novel-editor.png)

#### Comic & Panel Script Editor (Default Dark)
![Luminis Prosa comic and webtoon panel script editor in Default Dark theme](docs/screenshots/comic-editor.png)

#### Index Cards & Plot Grid (Default Light)
![Luminis Prosa index cards and plot grid view in Default Light theme](docs/screenshots/index-cards.png)

---

## Luminis Board

<p>
  <img src="assets/board-icon.png" alt="Luminis Board icon" width="28" align="absmiddle" />
  <strong>Vector storyboard and animatics studio with SVG panels and OpenTimelineIO timelines.</strong>
</p>

Luminis Board combines a multi-layer vector drawing stage, a storyboard card wall, keyframed 2D camera moves, and frame-accurate animatic playback inside a single portable file.

### Storyboarding & Animatics Tools
- **Vector Stage:** Pressure-sensitive vector brushes, vector eraser, shape tools (rectangle, ellipse, line, arrow, triangle), image insertion (`Ctrl+Shift+I` or canvas drag-and-drop), eyedropper, persistent object rotation with oriented selection boxes, canvas pan/rotate/flip, onion skinning, safe frames, and rule-of-thirds guides.
- **Layers & Color:** Per-panel multi-layer stack with visibility, lock, opacity, and reordering, plus a live HSV color wheel.
- **Timeline & Wall Views (`Shift+W`):** Switch between **Timeline** (drawing stage, frame-accurate playback, `J`/`K`/`L` shuttling, panel splitting, markers, and audio tracks) and **Wall** (scene-grouped or flat panel cards with S/M/L card sizing, live thumbnails, inline action/dialogue/camera notes, duration steppers, and drag-and-drop reordering).
- **2D Camera Keyframes:** Keyframe pan, zoom, and rotation per panel with linear or eased interpolation and live **Camera View** preview (`Tab`).
- **Custom Specs & Presets:** Aspect and resolution presets (1080p, 4K, Scope, Vertical, Square) and frame rates (`12`, `24`, `25`, `30`, `60` fps), or any custom width, height, and FPS (`1–120`).
- **Portable `.lboard` Container:** Saves a single Deflate-compressed `.lboard` archive containing `project.json`, an OpenTimelineIO `timeline.otio` edit list, per-panel `panel.svg` renders, lossless per-layer `.svg` files, and embedded image/audio assets. Also saves and opens unpacked OTIO project folders.

### Board Export Formats

| Output | Options |
| :--- | :--- |
| **Storyboard PDF** | 4 layouts (3-panel vertical, 2×2, 3×2, 1-panel full), US Letter / A4, optional cover page, Start->End camera boxes, and watermark |
| **MP4 Video** | Hardware-encoded H.264 (WebCodecs) with mixed AAC audio tracks |
| **PNG / JPG Panels** | All panels, active scene, picked panels, or individual panel export (folder of files or ZIP), custom scale, transparent PNG option, Start+End frames, and custom file naming |

### Board Screenshots

#### Vector Stage & Animatic Timeline (Default Dark)
![Luminis Board vector drawing stage and OpenTimelineIO animatic timeline in Default Dark theme](docs/screenshots/board-timeline.png)

#### Storyboard Wall View (Default Light)
![Luminis Board storyboard wall view with scene-grouped panel cards in Default Light theme](docs/screenshots/board-wall.png)

#### Export Studio (PDF, MP4, and PNG/JPG Panels)
![Luminis Board export studio for PDF, H.264 MP4 video, and PNG/JPG panels](docs/screenshots/board-export.png)

---

## Shared Platform

- **14 Light & Dark Themes (`packages/ui-tokens`):** Shared color palettes, typography, motion curves, and translucent surfaces across Luminis Prosa and Luminis Board.
- **Independent Auto-Updates:** Signed Tauri v2 in-app updates connected to GitHub Releases. Each app checks its own manifest (`latest-prosa.json` or `latest-board.json` on the `updater-manifests` branch), shows release notes and download progress in **Settings -> Updates**, and installs and restarts directly.

---

## Frequently Asked Questions

**Is Luminis Suite free and open source?**  
Yes. Both Luminis Prosa and Luminis Board are free software licensed under the [GNU General Public License v3.0](LICENSE). There are no subscriptions, accounts, or paywalled export formats.

**Does Luminis work offline?**  
Yes. Luminis Suite runs 100% locally on Windows, macOS, and Linux with zero telemetry and no cloud dependency.

**Can Luminis Prosa import and export Final Draft (`.fdx`) and Fountain (`.fountain`) scripts?**  
Yes. Luminis Prosa stores scripts in plain-text `.fountain` natively and includes a pure-Rust `.fdx` importer/exporter alongside WGA-paginated PDF and `.docx` export.

**What file format does Luminis Board use?**  
Luminis Board saves `.lboard` files (Deflate archives containing `project.json`, OpenTimelineIO `timeline.otio`, per-panel and per-layer `.svg` files, and embedded media) and can also read and write unpacked OTIO project folders.

**Which operating systems are supported?**  
Prebuilt installers are published on [GitHub Releases](https://github.com/thecavebirb/luminis-suite/releases) for Windows (`.exe` / `.msi`), macOS (universal `.dmg` for Apple Silicon and Intel), and Linux (`.AppImage` / `.deb`).

---

## Download

Prebuilt installers for **Windows** (`.exe` / `.msi`), **macOS** (universal `.dmg`), and **Linux** (`.AppImage` / `.deb`) are published on [GitHub Releases](https://github.com/thecavebirb/luminis-suite/releases).

- Luminis Prosa releases use `prosa-v*` tags.
- Luminis Board releases use `board-v*` tags.

---

## Development

Prerequisites: Node.js 22+, Rust (stable), and [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
```

Run either app in browser dev mode or as a Tauri desktop window:

```bash
# Luminis Prosa (port 1420)
npm run dev:prosa
npm run tauri:prosa dev

# Luminis Board (port 1422)
npm run dev:board
npm run tauri:board dev
```

Build frontends or native desktop installers:

```bash
# Build all workspace frontends
npm run build

# Build desktop installers
npm run tauri:prosa build
npm run tauri:board build
```

### Repository Structure

- `apps/prosa/` — Luminis Prosa React/ProseMirror frontend (`src/`) and Tauri v2 shell (`src-tauri/`).
- `apps/board/` — Luminis Board vector canvas, timeline, wall, exporters (`src/`), and Tauri v2 shell (`src-tauri/`).
- `packages/ui-tokens/` — Shared CSS design tokens, 14 Light/Dark themes, motion curves, and GitHub Release updater client.
- `crates/luminis-core/` — Pure-Rust manuscript engine for `.fountain`, `.md`, `.fdx`, pagination, diffs, reports, and PDF/EPUB/DOCX export.
- `crates/luminis-board-core/` — Pure-Rust storyboard data types, script import, and project helpers.
- `docs/` — GitHub Pages site (`docs/index.html`) and application screenshots (`docs/screenshots/`).
- `.github/workflows/` — Independent cross-platform release pipelines ([release-prosa.yml](.github/workflows/release-prosa.yml) and [release-board.yml](.github/workflows/release-board.yml)).

---

## License

Luminis Suite is free software licensed under the [GNU General Public License v3.0](LICENSE).
