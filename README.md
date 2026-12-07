# Luminis Prosa

Offline, plain-text writing studio for paginated screenplays (`.fountain`), long-form novels (`.md`), and comic/panel scripts.

Built with [Tauri](https://tauri.app/), React, ProseMirror, and Rust (`luminis-core`).

## Features

- **Screenplay & Stage Formats:** WGA-paginated screenplays (`.fountain`), stageplays, multi-cam, and audio dramas, plus `.fdx` import/export.
- **Long-Form Prose:** Trade book, Shunn manuscript, short story, and web novel layouts in plain-text Markdown.
- **Comic & Webtoon Panel Editor:** Structured page/panel scripting.
- **Project Tools:** Codex backlinks (`.luminis.json` sidecar), index cards, snapshots with redline diffs, cover editor, split reference pane, and PDF/EPUB/DOCX/FDX export.

## Development

Prerequisites: Node.js, Rust, and [Tauri system dependencies](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev
```

To build a release bundle locally:

```bash
npm run tauri build
```

## Releases

Tagged releases (`v*`) are built automatically for Windows, macOS, and Linux via GitHub Actions and published to **GitHub Releases**.

## License

Luminis Prosa is free software licensed under the [GNU General Public License v3.0](LICENSE).
