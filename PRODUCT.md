# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Solo indie writers drafting long-form creative work across multiple formats — screenplays, novels, short fiction, web novels, print comics, and webtoons — who want a focused desktop studio without subscribing to separate format-specific tools.

## Product Purpose

Luminis Prosa is an offline, local-first writing studio that turns plain-text `.fountain` and `.md` manuscripts into properly paginated drafts and submission-ready exports. Success means a writer can open a folder or file, stay in flow from first draft through structural revision, and export publication-grade PDF, FDX, EPUB, or DOCX deliverables without leaving the app or giving up file ownership.

## Positioning

- **Zero lock-in plain-text ownership:** Manuscripts live directly on disk as standard `.fountain` and `.md` files; optional project metadata (anchored notes, Codex entries, cuts/boneyard, revision state) lives in a human-readable `.luminis.json` sidecar beside the manuscript.
- **Multi-format studio with native Rust export:** One application covers Scripts (Screenplay, Stageplay, Multi-Cam Sitcom, Audio Drama), Prose (Trade 6×9 Novel, Shunn Manuscript, Flow, Short Story, Web Novel), and Sequential Art (Print Comic and Webtoon panel scripts), rendering PDF, FDX, EPUB 3, and DOCX natively in Rust (`luminis-core`) with no external office suite.
- **Industry-standard pagination built in:** WGA screenplay pagination, Trade Book / Shunn manuscript pagination, and Kenny Porter / Dark Horse comic & webtoon script layout work out of the box.
- **Offline, local-first, GPL-3.0 free software:** 100% offline with zero telemetry and prebuilt cross-platform desktop installers (Windows, macOS, Linux).

## Operating Context

- **Desktop-first writing sessions:** Used primarily as a Tauri v2 desktop application (with a Vite/browser fallback mode for web preview and development).
- **Keyboard-first writing flow:** Writers rely on `Tab` / `Shift+Tab` and `Enter` element cycling, `Mod+1..0` element shortcuts, `Mod+K` command palette, `Mod+F` find/replace, `Mod+Shift+X` cut-to-boneyard, and character/slugline autocomplete to draft without lifting their hands off the keyboard.
- **Three core workspace views:** Paginated **Page** editor, **Index Cards** / **Plot Grid** (or Panel Cards outline), and **Title Page / Cover Editor**, paired with a collapsible Navigator/Binder sidebar, Companion Inspector (Metadata, Notes, Cuts, Codex, Snapshots with redline diffs), Split Reference Pane, and Character Isolation mode.

## Capabilities and Constraints

- **Document formats & engines:** React 19 + TypeScript + ProseMirror frontend; Tauri v2 shell (`src-tauri/`); pure-Rust document, pagination, diff, report, and export engine (`crates/luminis-core/`).
- **Strict offline / privacy boundary:** No cloud sync requirement, no accounts, and no telemetry. All persistence is local filesystem (or browser `localStorage` in web preview).
- **Non-destructive plain-text round-trip:** Edits in any view must serialize cleanly back to `.fountain` or `.md` without silently dropping manuscript content.
- **Browser parity:** Currently maintained via JS fallback parsers/exporters in `src/bridge/`, though desktop Tauri is the primary shipping target.

## Brand Commitments

- **Name:** Luminis Prosa (by `cavebirb`).
- **License:** GNU General Public License v3.0 (`LICENSE`).
- **Assets:** Squircle quill app icon at `assets/app-icon.png`.

## Evidence on Hand

- `README.md` — Product overview, feature matrix, and export format table.
- `assets/app-icon.png` — Application icon.
- `docs/screenshots/screenplay-editor.png`, `docs/screenshots/novel-editor.png`, `docs/screenshots/comic-editor.png`, `docs/screenshots/index-cards.png` — Current desktop UI screenshots (Default Light and Default Dark themes).
- Built-in sample manuscripts and format templates in `src/samples/`.
- **Absences (do not fabricate):** No user testimonials, press quotes, commercial pricing tiers, or usage benchmarks exist.

## Product Principles

1. **Plain text is the source of truth.** Never trap manuscript prose or scripts inside opaque binary containers; keep sidecar metadata optional and human-readable.
2. **Keep the writer's hands on the keyboard.** High-frequency drafting, element switching, navigation, and revision actions must be fast and predictable from the keyboard.
3. **One studio, authentic format craft.** Each writing mode (screenplay, prose, comic/webtoon) must honor its medium's real pagination and export conventions rather than flattening everything into generic markdown.
4. **Offline and self-contained by default.** Every core workflow — drafting, outlining, diffing snapshots, and exporting print-ready files — works locally with zero external services.
