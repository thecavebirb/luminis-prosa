<p align="center">
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="84" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/board-icon.png" alt="Luminis Board icon" width="84" />
</p>

<h1 align="center">Luminis Suite</h1>

<p align="center">
  Offline, local-first desktop apps for writing and storyboarding — built with Tauri v2, React 19, TypeScript, and Rust.
</p>

<p align="center">
  <a href="https://github.com/thecavebirb/luminis-suite/releases">Download Releases</a> ·
  <a href="#apps">Apps</a> ·
  <a href="#luminis-prosa">Luminis Prosa</a> ·
  <a href="#luminis-board">Luminis Board</a> ·
  <a href="#development">Development</a> ·
  <a href="LICENSE">GPL-3.0 License</a>
</p>

---

Luminis Suite stores every project in open, inspectable files on disk with no cloud lock-in or external office tools required. Both apps share a unified design token package (14 Light and Dark palettes) and ship independent signed updates through GitHub Releases.

## Apps

| App | Purpose | Native Project Format | Release Tag |
| :--- | :--- | :--- | :--- |
| [**Luminis Prosa**](#luminis-prosa) | Plain-text studio for screenplays, novels, and comic/webtoon scripts | `.fountain`, `.md` + `.luminis.json` sidecar | `prosa-v*` |
| [**Luminis Board**](#luminis-board) | Vector storyboard and animatics studio | `.lboard` (Deflate archive: `timeline.otio` + SVG layers + assets) | `board-v*` |

---

## Luminis Prosa

<p>
  <img src="assets/app-icon.png" alt="Luminis Prosa" width="28" align="absmiddle" />
  <strong>Plain-text writing studio for paginated screenplays, novels, and panel scripts.</strong>
</p>

Your manuscripts stay in plain-text `.fountain` and `.md` files on disk, while optional project metadata (inline notes, Codex entries, boneyard cuts, snapshots, and revision state) lives in a `.luminis.json` sidecar beside the file.

### Writing Modes & Tools
- **Scripts (`.fountain`):** Screenplay (WGA Courier Prime 12pt), Stageplay, Multi-Cam Sitcom, and Audio Drama.
- **Prose (`.md`):** Novel (Trade Book 6×9, Shunn Standard Manuscript, or Pageless Flow), Short Story, and Web Novel.
- **Sequential Art (`.md`):** Print Comic and Webtoon panel scripts on paginated Courier pages (Kenny Porter / Dark Horse layout) with auto-numbered pages, episodes, and panels, `Tab` element cycling (`Panel`, `Character`, `Dialogue`, `Caption`, `SFX`), and character autocomplete.
- **Three Views:** Paginated **Page** view, **Index Cards** / plot grid, and **Title Page / Cover Editor**.
- **Revision & Reference:** Cursor-anchored **Notes**, **Cuts** (boneyard), **Codex** with automatic scene backlinks, **Snapshots** with redline diffs, **Revision Mode** with locked A-pages and colored draft sets, **Split Reference Pane**, **Character Isolation**, writing sprint timer, and session word-count goals.

### Prosa Export Formats
Rendered natively in Rust (`crates/luminis-core`):

| Manuscript Type | Export Formats |
| :--- | :--- |
| **Screenplay / Scripts** | Industry PDF (Courier Prime 12pt, WGA margins, optional watermark & scene numbers), Final Draft (`.fdx`), Word (`.docx`), Fountain (`.fountain`) |
| **Novel / Prose** | Print / Manuscript PDF (Trade 6×9 Book or Shunn Manuscript), EPUB 3 (`.epub` with cover & chapter navigation), Word (`.docx`), Markdown (`.md`) |
| **Comic / Webtoon** | Panel Script PDF (Courier Prime 12pt, Porter / Dark Horse comic & webtoon layout), Formatted Panel Script (`.txt`), Source Markdown (`.md` with YAML frontmatter) |

### Screenshots

#### Paginated Screenplay Studio (Default Light)
![Luminis Prosa Screenplay Editor](docs/screenshots/screenplay-editor.png)

#### Long-Form Novel & Prose Editor (Default Dark)
![Luminis Prosa Novel Editor](docs/screenshots/novel-editor.png)

#### Comic & Panel Script Editor (Default Dark)
![Luminis Prosa Comic Editor](docs/screenshots/comic-editor.png)

#### Index Cards & Plot Grid (Default Light)
![Luminis Prosa Index Cards](docs/screenshots/index-cards.png)

---

## Luminis Board

<p>
  <img src="assets/board-icon.png" alt="Luminis Board" width="28" align="absmiddle" />
  <strong>Vector storyboard and animatics studio with SVG panels and OpenTimelineIO timelines.</strong>
</p>

Luminis Board combines a multi-layer vector drawing stage, a storyboard card wall, keyframed 2D camera moves, and frame-accurate animatic playback inside a single portable file.

### Storyboarding & Animatics Tools
- **Vector Stage:** Pressure-sensitive vector brushes, vector eraser, shape tools (rectangle, ellipse, line, arrow, triangle), image insertion (`Ctrl+Shift+I` or canvas drag-and-drop), eyedropper, persistent object rotation with oriented selection boxes, canvas pan/rotate/flip, onion skinning, safe frames, and rule-of-thirds guides.
- **Layers & Color:** Per-panel multi-layer stack with visibility, lock, opacity, and reordering, plus a live HSV color wheel.
- **Timeline & Wall Views (`Shift+W`):** Switch between **Timeline** (drawing stage, frame-accurate playback, `J`/`K`/`L` shuttling, panel splitting, markers, and audio tracks) and **Wall** (scene-grouped or flat panel cards with S/M/L card sizing, live thumbnails, inline action/dialogue/camera notes, duration steppers, and drag-and-drop reordering).
- **2D Camera Keyframes:** Keyframe pan, zoom, and rotation per panel with linear or eased interpolation and live **Camera View** preview (`Tab`).
- **Custom Specs & Presets:** Choose aspect/resolution presets (1080p, 4K, Scope, Vertical, Square) and frame rates (`12`, `24`, `25`, `30`, `60` fps) or enter any custom width, height, and FPS (`1–120`) on the Welcome screen or in Studio Settings.
- **Portable `.lboard` Container:** Saves a single Deflate-compressed `.lboard` archive containing `project.json`, an OpenTimelineIO `timeline.otio` edit list, per-panel `panel.svg` renders, lossless per-layer `.svg` files, and embedded image/audio assets. Also saves and opens unpacked OTIO project folders.

### Board Export Formats

| Output | Options |
| :--- | :--- |
| **Storyboard PDF** | 4 layouts (3-panel vertical, 2×2, 3×2, 1-panel full), US Letter / A4, optional cover page, Start->End camera boxes, and watermark |
| **MP4 Video** | Hardware-encoded H.264 (WebCodecs) with mixed AAC audio tracks |
| **PNG / JPG Panels** | All panels, active scene, picked panels, or individual panel export (folder of files or ZIP), custom scale, transparent PNG option, Start+End frames, and custom file naming |

### Screenshots

#### Vector Stage & Animatic Timeline (Default Dark)
![Luminis Board Timeline View](docs/screenshots/board-timeline.png)

#### Storyboard Wall View (Default Light)
![Luminis Board Wall View](docs/screenshots/board-wall.png)

#### Export Studio (PDF, MP4, and PNG/JPG Panels)
![Luminis Board Export Studio](docs/screenshots/board-export.png)

---

## Shared Platform

- **14 Light & Dark Themes (`packages/ui-tokens`):** Shared color palettes, typography, motion curves, and translucent surfaces across Luminis Prosa and Luminis Board.
- **Independent Auto-Updates:** Signed Tauri v2 in-app updates connected to GitHub Releases. Each app checks its own manifest (`latest-prosa.json` or `latest-board.json` on the `updater-manifests` branch), shows release notes and download progress in **Settings -> Updates**, and installs and restarts directly.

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
- `.github/workflows/` — Independent cross-platform release pipelines ([release-prosa.yml](.github/workflows/release-prosa.yml) and [release-board.yml](.github/workflows/release-board.yml)).

---

## License

Luminis Suite is free software licensed under the [GNU General Public License v3.0](LICENSE).
