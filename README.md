<p align="center">
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="84" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/board-icon.png" alt="Luminis Board icon" width="84" />
</p>

<h1 align="center">Luminis Suite</h1>

<p align="center">
  <strong>Free, open-source, offline desktop apps for screenwriting, novel writing, comic scripting, and storyboarding.</strong><br />
  Built with Tauri v2, React 19, TypeScript, and Rust.
</p>

<p align="center">
  <a href="https://github.com/thecavebirb/luminis-suite/releases?q=prosa-v">
    <img src="https://img.shields.io/github/v/release/thecavebirb/luminis-suite?filter=prosa-v*&label=Luminis%20Prosa&color=255851" alt="Luminis Prosa latest release" />
  </a>
  <a href="https://github.com/thecavebirb/luminis-suite?q=board-v">
    <img src="https://img.shields.io/github/v/release/thecavebirb/luminis-suite?filter=board-v*&label=Luminis%20Board&color=c79a5b" alt="Luminis Board latest release" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-GPL--3.0-blue.svg" alt="GPL-3.0 License" />
  </a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-524d45.svg" alt="Windows, macOS, and Linux" />
</p>

<p align="center">
  <a href="https://thecavebirb.github.io/luminis-suite/">Website</a> ·
  <a href="https://github.com/thecavebirb/luminis-suite/releases">Download releases</a> ·
  <a href="#apps">Apps</a> ·
  <a href="#luminis-prosa">Luminis Prosa</a> ·
  <a href="#luminis-board">Luminis Board</a> ·
  <a href="#frequently-asked-questions">FAQ</a> ·
  <a href="#development">Development</a>
</p>

---

## What is Luminis Suite?

Luminis Suite is an offline, local-first desktop suite for screenwriters, novelists, comic writers, and storyboard artists. It includes two native applications.

- **Luminis Prosa.** A plain-text writing studio for screenplays, stageplays, novels, short fiction, and comic or webtoon scripts. It is an open-source, subscription-free alternative to Final Draft, Fade In, and Scrivener.
- **Luminis Board.** An SVG storyboard and animatics studio for sketching panels, blocking 2D camera moves, and cutting scenes to audio on an OpenTimelineIO timeline. It is an open-source alternative to Storyboarder and Storyboard Pro.

Every project saves directly to your drive in open, inspectable files (`.fountain`, `.md`, `.lboard`, `timeline.otio`, `.svg`, `.json`). Both apps run without accounts, subscriptions, telemetry, or internet access.

---

## Apps

| App | Purpose | Native project format | Supported exports | Release tag |
| :--- | :--- | :--- | :--- | :--- |
| [**Luminis Prosa**](#luminis-prosa) | Screenplay, novel, prose, and comic/webtoon script studio | `.fountain`, `.md` + `.luminis.json` sidecar | PDF, Final Draft (`.fdx`), Word (`.docx`), EPUB 3 (`.epub`), `.fountain`, `.md`, `.txt` | `prosa-v*` |
| [**Luminis Board**](#luminis-board) | Vector storyboard, animatic timeline, and camera studio | `.lboard` (Deflate archive: `timeline.otio` + SVG layers + assets) or unpacked OTIO folder | Storyboard PDF, H.264 MP4 + AAC audio, PNG or JPG panels (folder or ZIP) | `board-v*` |

---

## Why creatives use Luminis Suite

- **Plain-text and open-archive ownership.** Manuscripts save directly as `.fountain` and `.md` files that open in any text editor. Storyboards save as a `.lboard` ZIP archive containing a standard OpenTimelineIO `timeline.otio` edit list and lossless `.svg` layers.
- **Built-in submission and print exports.** The Rust engine in `crates/luminis-core` paginates WGA screenplays, Trade 6x9 and Shunn novels, and comic panel scripts. It exports `.pdf`, Final Draft (`.fdx`), Word (`.docx`), and `.epub` with no Microsoft Word, LibreOffice, or internet connection.
- **Private and offline by design.** Work on a flight or in an air-gapped studio with zero login walls, zero telemetry, and zero cloud sync.
- **Fast native desktop performance.** Built with Tauri v2 and Rust, with prebuilt installers for Windows (`.exe`, `.msi`), macOS (universal `.dmg`), and Linux (`.AppImage`, `.deb`).
- **14 Light and Dark palettes.** Both apps share `packages/ui-tokens` with 14 palettes tuned for long day and night sessions, plus signed in-app updates via GitHub Releases.

---

## Luminis Prosa

<p>
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="28" align="absmiddle" />
  <strong>Plain-text writing studio for paginated screenplays, novels, and comic or webtoon panel scripts.</strong>
</p>

Your manuscripts stay in plain-text `.fountain` and `.md` files on disk. Optional project metadata (inline notes, Codex entries, boneyard cuts, snapshots, and revision state) lives in a human-readable `.luminis.json` sidecar beside the file.

### Writing modes and tools
- **Scripts (`.fountain`).** Screenplay (WGA Courier Prime 12pt), Stageplay, Multi-Cam Sitcom, and Audio Drama.
- **Prose (`.md`).** Novel (Trade Book 6x9, Shunn Standard Manuscript, or Pageless Flow), Short Story, and Web Novel.
- **Sequential art (`.md`).** Print Comic and Webtoon panel scripts on paginated Courier pages (Kenny Porter / Dark Horse layout) with auto-numbered pages, episodes, and panels, `Tab` element cycling (`Panel`, `Character`, `Dialogue`, `Caption`, `SFX`), and character autocomplete.
- **Three views.** Paginated **Page** view, **Index Cards** plot grid, and **Title Page / Cover Editor**.
- **Revision and reference.** Cursor-anchored **Notes**, **Cuts** (boneyard), **Codex** with automatic scene backlinks, **Snapshots** with redline diffs, **Revision Mode** with locked A-pages and colored draft sets, **Split Reference Pane**, **Character Isolation**, writing sprint timer, and session word-count goals.
- **Keyboard-first workflow.** `Tab` / `Shift+Tab` and `Enter` element cycling, `Mod+1..0` element shortcuts, `Mod+K` command palette, `Mod+F` find and replace, `Mod+Shift+X` cut to boneyard, and character or slugline autocomplete.

### Prosa export formats
Rendered natively in Rust (`crates/luminis-core`):

| Manuscript type | Export formats |
| :--- | :--- |
| **Screenplay / Scripts** | Industry PDF (Courier Prime 12pt, WGA margins, optional watermark and scene numbers), Final Draft (`.fdx`), Word (`.docx`), Fountain (`.fountain`) |
| **Novel / Prose** | Print or Manuscript PDF (Trade 6x9 Book or Shunn Manuscript), EPUB 3 (`.epub` with cover and chapter navigation), Word (`.docx`), Markdown (`.md`) |
| **Comic / Webtoon** | Panel Script PDF (Courier Prime 12pt, Porter / Dark Horse comic and webtoon layout), Formatted Panel Script (`.txt`), Source Markdown (`.md` with YAML frontmatter) |

### Prosa screenshots

#### Paginated screenplay studio (Default Light)
![Luminis Prosa paginated Fountain screenplay editor in Default Light theme](docs/screenshots/screenplay-editor.png)

#### Long-form novel and prose editor (Default Dark)
![Luminis Prosa long-form novel and prose editor in Default Dark theme](docs/screenshots/novel-editor.png)

#### Comic and panel script editor (Default Dark)
![Luminis Prosa comic and webtoon panel script editor in Default Dark theme](docs/screenshots/comic-editor.png)

#### Index cards and plot grid (Default Light)
![Luminis Prosa index cards and plot grid view in Default Light theme](docs/screenshots/index-cards.png)

---

## Luminis Board

<p>
  <img src="assets/board-icon.png" alt="Luminis Board icon" width="28" align="absmiddle" />
  <strong>Vector storyboard and animatics studio with SVG panels and OpenTimelineIO timelines.</strong>
</p>

Luminis Board combines a multi-layer vector drawing stage, a storyboard card wall, keyframed 2D camera moves, and frame-accurate animatic playback inside a single portable file.

### Storyboarding and animatics tools
- **Vector stage.** Pressure-sensitive vector brushes, vector eraser, shape tools (rectangle, ellipse, line, arrow, triangle), image insertion (`Ctrl+Shift+I` or canvas drag and drop), eyedropper, persistent object rotation with oriented selection boxes, canvas pan/rotate/flip, onion skinning, safe frames, and rule-of-thirds guides.
- **Layers and color.** Per-panel multi-layer stack with visibility, lock, opacity, and reordering, plus a live HSV color wheel.
- **Timeline and Wall views (`Shift+W`).** Switch between **Timeline** (drawing stage, frame-accurate playback, `J`/`K`/`L` shuttling, panel splitting, markers, and audio tracks) and **Wall** (scene-grouped or flat panel cards with S/M/L card sizing, live thumbnails, inline action, dialogue, and camera notes, duration steppers, and drag-and-drop reordering).
- **2D camera keyframes.** Keyframe pan, zoom, and rotation per panel with linear or eased interpolation and live **Camera View** preview (`Tab`).
- **Custom specs and presets.** Choose aspect and resolution presets (1080p, 4K, Scope, Vertical, Square) and frame rates (`12`, `24`, `25`, `30`, `60` fps), or enter any custom width, height, and FPS (`1` to `120`).
- **Portable `.lboard` container.** Saves a single Deflate-compressed `.lboard` archive containing `project.json`, an OpenTimelineIO `timeline.otio` edit list, per-panel `panel.svg` renders, lossless per-layer `.svg` files, and embedded image and audio assets. Also saves and opens unpacked OTIO project folders.

### Board export formats

| Output | Options |
| :--- | :--- |
| **Storyboard PDF** | 4 layouts (3-panel vertical, 2x2, 3x2, 1-panel full), US Letter / A4, optional cover page, start and end camera boxes, and watermark |
| **MP4 Video** | Hardware-encoded H.264 (WebCodecs) with mixed AAC audio tracks |
| **PNG / JPG Panels** | All panels, active scene, picked panels, or individual panel export (folder of files or ZIP), custom scale, transparent PNG option, start and end frames, and custom file naming |

### Board screenshots

#### Vector stage and animatic timeline (Default Dark)
![Luminis Board vector drawing stage and OpenTimelineIO animatic timeline in Default Dark theme](docs/screenshots/board-timeline.png)

#### Storyboard wall view (Default Light)
![Luminis Board storyboard wall view with scene-grouped panel cards in Default Light theme](docs/screenshots/board-wall.png)

#### Export studio (PDF, MP4, and PNG or JPG panels)
![Luminis Board export studio for PDF, H.264 MP4 video, and PNG or JPG panels](docs/screenshots/board-export.png)

---

## Shared platform

- **14 Light and Dark themes (`packages/ui-tokens`).** Shared color palettes, typography, motion curves, and translucent surfaces across Luminis Prosa and Luminis Board.
- **Independent auto-updates.** Signed Tauri v2 in-app updates connected to GitHub Releases. Each app checks its own manifest (`latest-prosa.json` or `latest-board.json` on the `updater-manifests` branch), displays release notes and download progress in **Settings**, **Updates**, and installs and restarts directly.

---

## Frequently asked questions

**Is Luminis Suite free and open source?**  
Yes. Both Luminis Prosa and Luminis Board are free software licensed under the [GNU General Public License v3.0](LICENSE). There are no subscriptions, accounts, or paywalled export formats.

**Does Luminis work offline?**  
Yes. Luminis Suite runs 100% locally on Windows, macOS, and Linux with zero telemetry and no cloud dependency.

**Can Luminis Prosa import and export Final Draft (`.fdx`) and Fountain (`.fountain`) scripts?**  
Yes. Luminis Prosa stores scripts in plain-text `.fountain` natively and includes a pure-Rust `.fdx` importer and exporter alongside WGA-paginated PDF and `.docx` export.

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

### Repository structure

- `apps/prosa/` contains the Luminis Prosa React/ProseMirror frontend (`src/`) and Tauri v2 shell (`src-tauri/`).
- `apps/board/` contains the Luminis Board vector canvas, timeline, wall, exporters (`src/`), and Tauri v2 shell (`src-tauri/`).
- `packages/ui-tokens/` contains shared CSS design tokens, 14 Light/Dark themes, motion curves, and the GitHub Release updater client.
- `crates/luminis-core/` contains the pure-Rust manuscript engine for `.fountain`, `.md`, `.fdx`, pagination, diffs, reports, and PDF/EPUB/DOCX export.
- `crates/luminis-board-core/` contains the pure-Rust storyboard data types, script import, and project helpers.
- `docs/` contains the GitHub Pages site (`docs/index.html`) and application screenshots (`docs/screenshots/`).
- `.github/workflows/` contains independent cross-platform release pipelines ([release-prosa.yml](.github/workflows/release-prosa.yml) and [release-board.yml](.github/workflows/release-board.yml)).

---

## License

Luminis Suite is free software licensed under the [GNU General Public License v3.0](LICENSE).
