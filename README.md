<p align="center">
  <img src="assets/app-icon.png" alt="Luminis Prosa icon" width="96" />
</p>

<h1 align="center">Luminis Prosa</h1>

<p align="center">
  Offline, plain-text writing studio for paginated screenplays, novels, and panel scripts.
</p>

<p align="center">
  <a href="https://github.com/thecavebirb/luminis-prosa/releases">Download Releases</a> ·
  <a href="#features">Features</a> ·
  <a href="#export-formats">Export Formats</a> ·
  <a href="#development">Development</a> ·
  <a href="LICENSE">GPL-3.0 License</a>
</p>

---

Luminis Prosa is a local-first desktop studio built with Tauri, React, ProseMirror, and Rust (`luminis-core`). Your manuscripts stay in plain-text `.fountain` and `.md` files on disk, while optional project metadata (notes, Codex entries, cuts, and revision state) lives in a human-readable `.luminis.json` sidecar file beside your manuscript.

## Screenshots

### Paginated Screenplay Studio (Default Light)
WGA-paginated screenplay editor with scene numbering, dual dialogue, inline notes, and live scene navigation.

![Luminis Prosa Screenplay Editor](docs/screenshots/screenplay-editor.png)

### Long-Form Novel & Prose Editor (Default Dark)
Distraction-free paginated prose editor with chapter/scene outline, drop caps, scene breaks, and session word-count tracking.

![Luminis Prosa Novel Editor](docs/screenshots/novel-editor.png)

### Comic & Panel Script Editor (Default Dark)
Paginated blank-page comic and webtoon editor in Courier Prime following the Kenny Porter / Dark Horse script layout, with auto-numbered `PAGE` / `EPISODE` and inline `Panel N.` blocks, `Tab` element cycling (`Panel`, `Character`, `Dialogue`, `Caption`, `SFX`), character autocomplete, and a Cards outliner.

![Luminis Prosa Comic Editor](docs/screenshots/comic-editor.png)

### Index Cards & Plot Grid (Default Light)
Reorder chapters and scenes, write synopses, and organize story beats across a corkboard or plot grid.

![Luminis Prosa Index Cards](docs/screenshots/index-cards.png)

## Features

### Writing Modes & Templates
- **Scripts (`.fountain`):** Screenplay (WGA Courier Prime 12pt), Stageplay, Multi-Cam Sitcom, and Audio Drama.
- **Prose (`.md`):** Novel (Trade Book 6×9, Shunn Manuscript, or continuous Flow), Short Story, and Web Novel.
- **Sequential Art (`.md`):** Print Comic and Webtoon panel scripts on paginated Courier pages (Porter / Dark Horse layout) with auto-numbered pages, episodes, and panels, `Tab` element switching, and a Cards outline view.

### Workspace & Revision Tools
- **Three View Modes:** Switch between paginated **Page** view, **Index Cards** / **Plot Grid**, and **Title Page / Cover Editor**.
- **Companion Inspector:** Keep **Notes** anchored to cursor positions, stash deleted passages in **Cuts**, track characters/locations/props with automatic scene backlinks in the **Codex**, and compare **Snapshots** with redline diffs.
- **Navigator & Binder:** Open individual files or entire project folders, and drag to reorder chapters or scenes.
- **Focus & Reference:** Open a **Split Reference Pane** side by side with your draft, filter lines for a single speaker with **Character Isolation**, and track **Session Word-Count** goals and manuscript insights.

## Export Formats

Luminis Prosa renders exports natively in Rust (`luminis-core`) with no external office suite required:

| Manuscript Type | Available Exports |
| :--- | :--- |
| **Screenplay / Scripts** | Industry PDF (Courier Prime 12pt, WGA margins, optional watermark & scene numbers), Final Draft (`.fdx`), Word (`.docx`), Fountain (`.fountain`) |
| **Novel / Prose** | Print / Manuscript PDF (Trade 6×9 Book or Shunn Manuscript), EPUB 3 (`.epub` with cover & chapter navigation), Word (`.docx`), Markdown (`.md`) |
| **Comic / Webtoon** | Panel Script PDF (Courier Prime 12pt, Porter / Dark Horse comic & webtoon layout with title page and running headers), Formatted Panel Script (`.txt`), Luminis Prosa Source (`.md` with YAML frontmatter) |

## Download

Prebuilt installers for **Windows** (`.exe` / `.msi`), **macOS** (universal `.dmg`), and **Linux** (`.AppImage` / `.deb`) are published on [GitHub Releases](https://github.com/thecavebirb/luminis-prosa/releases).

## Development

Prerequisites: Node.js, Rust, and [Tauri system prerequisites](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev
```

Build release installers locally:

```bash
npm run tauri build
```

### Repository Structure
- `src/` — React + TypeScript UI and ProseMirror editors (screenplay, novel, and panel).
- `src-tauri/` — Tauri v2 desktop shell, file I/O, sidecar persistence, and snapshot commands.
- `crates/luminis-core/` — Pure-Rust document engine handling `.fountain`, `.md`, `.fdx`, pagination, diffs, reports, and PDF/EPUB/DOCX export.

## License

Luminis Prosa is free software licensed under the [GNU General Public License v3.0](LICENSE).
