export type DocumentKind = "screenplay" | "novel" | "panel";
export type ScriptFormat = "screenplay" | "stageplay" | "multicam" | "audio_drama";
export type PanelFormat = "comic" | "webtoon";
export type PaperSize = "us_letter" | "a4";
export type NovelLayout = "book" | "shunn" | "flow" | "short_story" | "web_novel";
export type ThemeColorScheme = "light" | "dark" | "system";
export type ThemePaletteId =
  | "default"
  | "deep-pine"
  | "coastal-ember"
  | "velvet-dusk"
  | "midnight-lagoon"
  | "sepia-ink"
  | "matcha-mist"
  | "nordic-frost"
  | "rose-quartz"
  | "espresso"
  | "gruvbox-warm"
  | "nord-night"
  | "obsidian-oled"
  | "crimson-noir";

export interface ThemePaletteMeta {
  id: ThemePaletteId;
  label: string;
  defaultMode: "light" | "dark";
  lightSwatches: [string, string, string, string];
  darkSwatches: [string, string, string, string];
}

export const THEME_PALETTES: ThemePaletteMeta[] = [
  {
    id: "default",
    label: "Default",
    defaultMode: "light",
    lightSwatches: ["#EEEBE4", "#FDFCFA", "#1C1A17", "#255851"],
    darkSwatches: ["#0D0E11", "#181A1F", "#ECE8DF", "#C79A5B"],
  },
  {
    id: "deep-pine",
    label: "Deep Pine",
    defaultMode: "dark",
    lightSwatches: ["#EFF6F1", "#8CBC93", "#0A534E", "#25845F"],
    darkSwatches: ["#021E23", "#0A534E", "#25845F", "#8CBC93"],
  },
  {
    id: "coastal-ember",
    label: "Coastal Ember",
    defaultMode: "light",
    lightSwatches: ["#EFE9DE", "#77ADB0", "#2C353F", "#FF561C"],
    darkSwatches: ["#1E252C", "#2C353F", "#77ADB0", "#FF561C"],
  },
  {
    id: "velvet-dusk",
    label: "Velvet Dusk",
    defaultMode: "dark",
    lightSwatches: ["#FAF0E7", "#BAB5C8", "#5C5371", "#322B42"],
    darkSwatches: ["#322B42", "#5C5371", "#BAB5C8", "#FAF0E7"],
  },
  {
    id: "midnight-lagoon",
    label: "Midnight Lagoon",
    defaultMode: "dark",
    lightSwatches: ["#EEF6F8", "#374F6B", "#15203F", "#1F8E8C"],
    darkSwatches: ["#030B27", "#15203F", "#374F6B", "#5BC1BF"],
  },
  {
    id: "sepia-ink",
    label: "Sepia Ink",
    defaultMode: "light",
    lightSwatches: ["#F6EFE2", "#E8DEC8", "#433422", "#B55D32"],
    darkSwatches: ["#1E1812", "#2C231A", "#E8DEC8", "#D97C4A"],
  },
  {
    id: "matcha-mist",
    label: "Matcha Mist",
    defaultMode: "light",
    lightSwatches: ["#F2F5EE", "#DCE5D5", "#28362B", "#4E7A51"],
    darkSwatches: ["#161E18", "#222E25", "#DCE5D5", "#7AB57E"],
  },
  {
    id: "nordic-frost",
    label: "Nordic Frost",
    defaultMode: "light",
    lightSwatches: ["#F2F5F9", "#E2E9F2", "#243040", "#3B74B8"],
    darkSwatches: ["#141B24", "#1F2A38", "#C8D7E8", "#6CA3E3"],
  },
  {
    id: "rose-quartz",
    label: "Rose Quartz",
    defaultMode: "light",
    lightSwatches: ["#FBF4F3", "#F1E3E2", "#3D2C31", "#C25970"],
    darkSwatches: ["#22191C", "#302328", "#F1E3E2", "#E27D93"],
  },
  {
    id: "espresso",
    label: "Espresso",
    defaultMode: "dark",
    lightSwatches: ["#F5EFEA", "#E6D9CE", "#2B1F18", "#B8662B"],
    darkSwatches: ["#1A1411", "#261E19", "#D6C3B3", "#D98A4E"],
  },
  {
    id: "gruvbox-warm",
    label: "Gruvbox Warm",
    defaultMode: "dark",
    lightSwatches: ["#FBF1C7", "#EBDBB2", "#3C3836", "#D65D0E"],
    darkSwatches: ["#1D2021", "#282828", "#EBDBB2", "#FE8019"],
  },
  {
    id: "nord-night",
    label: "Nord Night",
    defaultMode: "dark",
    lightSwatches: ["#ECEFF4", "#D8DEE9", "#2E3440", "#5E81AC"],
    darkSwatches: ["#2E3440", "#3B4252", "#ECEFF4", "#88C0D0"],
  },
  {
    id: "obsidian-oled",
    label: "Obsidian OLED",
    defaultMode: "dark",
    lightSwatches: ["#FFFFFF", "#F2F4F7", "#0E0E10", "#2F6FEB"],
    darkSwatches: ["#000000", "#0D0D0F", "#EAEAEA", "#6E9EFF"],
  },
  {
    id: "crimson-noir",
    label: "Crimson Noir",
    defaultMode: "dark",
    lightSwatches: ["#FAF3F5", "#F0E2E6", "#2E1A21", "#BE3B50"],
    darkSwatches: ["#191215", "#261B20", "#F2E4E8", "#E05A6D"],
  },
];

export type ThemeMode = string; // "default:light" | "deep-pine:dark" | legacy "daylight"|"sepia"|"dark"

const PALETTE_SET = new Set<string>(THEME_PALETTES.map((p) => p.id));

export function parseThemePref(raw?: string | null): {
  palette: ThemePaletteId;
  mode: ThemeColorScheme;
} {
  const s = (raw || "default:light").trim();
  if (s === "daylight" || s === "light") return { palette: "default", mode: "light" };
  if (s === "sepia") return { palette: "sepia-ink", mode: "light" };
  if (s === "dark") return { palette: "default", mode: "dark" };
  if (s === "system") return { palette: "default", mode: "system" };
  if (s.includes(":")) {
    const [p, m] = s.split(":");
    const palette: ThemePaletteId = PALETTE_SET.has(p) ? (p as ThemePaletteId) : "default";
    const mode: ThemeColorScheme =
      m === "light" || m === "dark" || m === "system" ? m : "light";
    return { palette, mode };
  }
  const found = THEME_PALETTES.find((t) => t.id === s);
  if (found) return { palette: found.id, mode: found.defaultMode };
  return { palette: "default", mode: "light" };
}

export function formatThemePref(palette: ThemePaletteId, mode: ThemeColorScheme): string {
  return `${palette}:${mode}`;
}
export type ViewMode = "page" | "cards" | "cover";
export type InspectorTab = "meta" | "notes" | "boneyard" | "codex" | "reports" | "snapshots";
export type SplitMode = "none" | "vertical" | "horizontal";
export type SplitContentMode = "same_doc" | "cards" | "tab";

export type InlineRun =
  | {
      kind: "text";
      text: string;
      bold?: boolean;
      italic?: boolean;
      underline?: boolean;
      strike?: boolean;
    }
  | {
      kind: "note";
      text: string;
    };

export interface TitlePageEntry {
  key: string;
  values: string[];
}

export type DualColumnBlock =
  | {
      type: "character";
      id: string;
      name: string;
      extension?: string | null;
      forced?: boolean;
    }
  | {
      type: "parenthetical";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "dialogue";
      id: string;
      runs: InlineRun[];
    };

export type ScreenplayBlock =
  | {
      type: "scene_heading";
      id: string;
      runs: InlineRun[];
      scene_number?: string | null;
      forced?: boolean;
    }
  | {
      type: "action";
      id: string;
      runs: InlineRun[];
      forced?: boolean;
    }
  | {
      type: "character";
      id: string;
      name: string;
      extension?: string | null;
      forced?: boolean;
      dual?: boolean;
    }
  | {
      type: "parenthetical";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "dialogue";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "dual_dialogue";
      id: string;
      left: DualColumnBlock[];
      right: DualColumnBlock[];
    }
  | {
      type: "transition";
      id: string;
      runs: InlineRun[];
      forced?: boolean;
    }
  | {
      type: "centered";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "lyric";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "section";
      id: string;
      depth: number;
      text: string;
    }
  | {
      type: "synopsis";
      id: string;
      text: string;
    }
  | {
      type: "page_break";
      id: string;
    }
  | {
      type: "boneyard";
      id: string;
      text: string;
    };

export interface ScreenplayDoc {
  title_page: TitlePageEntry[];
  blocks: ScreenplayBlock[];
}

export interface NovelMetadata {
  title: string;
  subtitle: string;
  author: string;
  surname: string;
  draft_date: string;
  target_words?: number | null;
  cover_style?: string;
  cover_bg?: string;
  cover_text?: string;
  cover_accent?: string;
  cover_image?: string;
  extra: [string, string][];
}

export type NovelBlock =
  | {
      type: "chapter_heading";
      id: string;
      text: string;
      synopsis?: string | null;
    }
  | {
      type: "scene_heading";
      id: string;
      text: string;
      synopsis?: string | null;
    }
  | {
      type: "scene_break";
      id: string;
    }
  | {
      type: "paragraph";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "block_quote";
      id: string;
      runs: InlineRun[];
    }
  | {
      type: "boneyard";
      id: string;
      text: string;
    };

export interface NovelDoc {
  metadata: NovelMetadata;
  blocks: NovelBlock[];
}

export type PanelLineKind = "dialogue" | "caption" | "sfx";

export interface PanelLine {
  id: string;
  kind: PanelLineKind;
  character?: string;
  text: string;
}

export type PanelHeight = "tight" | "standard" | "tall";

export interface PanelItem {
  id: string;
  shot: string;
  height: PanelHeight;
  visual: string;
  lines: PanelLine[];
  scrollGapAfter?: string | null; // e.g. "SCROLL PAUSE" | "BELOW-THE-FOLD REVEAL"
}

export interface PanelContainer {
  id: string;
  title: string;
  hook?: string;
  panels: PanelItem[];
}

export interface PanelScriptDoc {
  format: PanelFormat;
  title: string;
  author: string;
  issue_or_episode: string;
  containers: PanelContainer[];
}

export type DocumentPayload =
  | { kind: "screenplay"; doc: ScreenplayDoc }
  | { kind: "novel"; doc: NovelDoc }
  | { kind: "panel"; doc: PanelScriptDoc };

export interface ScreenplayOutlineItem {
  block_id: string;
  kind: "section" | "scene";
  depth: number;
  title: string;
  scene_number?: string | null;
  page: number;
  eighths: string;
}

export interface ScreenplayCard {
  block_id: string;
  scene_number?: string | null;
  heading: string;
  synopsis: string;
  page: number;
  word_count: number;
  int_ext: string;
  time_of_day: string;
}

export interface CharacterStat {
  name: string;
  dialogue_blocks: number;
  word_count: number;
  scene_count: number;
  percentage: number;
}

export interface LocationStat {
  location: string;
  scene_count: number;
  int_count: number;
  ext_count: number;
}

export interface DayNightStat {
  label: string;
  count: number;
}

export interface NoteRef {
  block_id: string;
  context: string;
  text: string;
}

export interface EchoFinding {
  word: string;
  block_id: string;
  distance_words: number;
  snippet: string;
}

export interface ScreenplayReports {
  total_pages: number;
  est_runtime_minutes: number;
  total_words: number;
  scene_count: number;
  dialogue_ratio_pct: number;
  outline: ScreenplayOutlineItem[];
  cards: ScreenplayCard[];
  characters: CharacterStat[];
  locations: LocationStat[];
  day_night: DayNightStat[];
  notes: NoteRef[];
  echoes: EchoFinding[];
}

export interface NovelOutlineItem {
  block_id: string;
  kind: "chapter" | "scene";
  title: string;
  word_count: number;
}

export interface NovelCard {
  block_id: string;
  kind: "chapter" | "scene";
  title: string;
  synopsis: string;
  preview: string;
  word_count: number;
}

export interface NovelReports {
  total_words: number;
  est_reading_minutes: number;
  chapter_count: number;
  scene_count: number;
  target_words?: number | null;
  target_progress_pct?: number | null;
  outline: NovelOutlineItem[];
  cards: NovelCard[];
  notes: NoteRef[];
  echoes: EchoFinding[];
}

export interface SnapshotInfo {
  id: string;
  created_at: string;
  label?: string | null;
  bytes: number;
}

export interface RedlineSegment {
  kind: "equal" | "insert" | "delete";
  text: string;
}

export interface RedlineParagraph {
  changed: boolean;
  segments: RedlineSegment[];
}

export interface RedlineDiff {
  words_added: number;
  words_removed: number;
  changed_paragraphs: number;
  total_paragraphs: number;
  paragraphs: RedlineParagraph[];
}

export interface RecentFileEntry {
  path: string;
  title: string;
  kind: DocumentKind;
  opened_at: string;
}

export interface OpenDocumentTab {
  tabId: string;
  path: string | null;
  title: string;
  kind: DocumentKind;
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc;
  dirty: boolean;
  lastSavedAt: string | null;
  version: number; // increments when replaced externally (snapshot/open/card reorder)
  sidecar: LuminisSidecar;
  binderFolder?: string | null;
  binderFiles?: BinderFileEntry[];
  selectedBinderPaths?: string[];
}

export type CodexCategory = "character" | "location" | "object" | "lore" | "subplot";

export interface CodexEntry {
  id: string;
  category: CodexCategory;
  name: string;
  aliases: string[];
  summary: string;
  notes: string;
}

export interface PlotLane {
  id: string;
  name: string;
  color: string;
}

export interface CompilePreset {
  id: string;
  name: string;
  format: "pdf" | "fdx" | "epub" | "docx" | "fountain" | "markdown";
  include_title_page: boolean;
  include_notes: boolean;
  include_synopses: boolean;
  watermark: string;
}

export interface RevisionSet {
  id: string;
  name: string;
  color: string;
  date: string;
}

export interface RevisionState {
  enabled: boolean;
  active_set_id: string;
  sets: RevisionSet[];
  revised_blocks: Record<string, string>;
  pages_locked: boolean;
  locked_page_map: Record<string, number>;
  omitted_scene_ids: string[];
}

export interface LuminisSidecar {
  version: number;
  doc_id: string;
  codex: CodexEntry[];
  plot_lanes: PlotLane[];
  card_lanes: Record<string, string[]>;
  card_colors: Record<string, string>;
  excluded_scene_ids: string[];
  compile_presets: CompilePreset[];
  revision: RevisionState;
  session_target_words?: number | null;
  custom_dictionary: string[];
}

export interface BinderFileEntry {
  path: string;
  name: string;
  kind: DocumentKind;
  content: string;
}

export interface ProjectFolderResult {
  folderPath: string;
  folderName: string;
  kind: DocumentKind;
  files: BinderFileEntry[];
}

export const DEFAULT_REVISION_SETS: RevisionSet[] = [
  { id: "rev-blue", name: "Blue Draft", color: "#3b82f6", date: "" },
  { id: "rev-pink", name: "Pink Draft", color: "#ec4899", date: "" },
  { id: "rev-yellow", name: "Yellow Draft", color: "#eab308", date: "" },
  { id: "rev-green", name: "Green Draft", color: "#22c55e", date: "" },
  { id: "rev-goldenrod", name: "Goldenrod Draft", color: "#d97706", date: "" },
];

export function createDefaultSidecar(docId?: string): LuminisSidecar {
  return {
    version: 1,
    doc_id: docId || `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    codex: [],
    plot_lanes: [
      { id: "lane-a", name: "A-Plot", color: "#3b82f6" },
      { id: "lane-b", name: "B-Plot", color: "#8b5cf6" },
      { id: "lane-char", name: "Character Arc", color: "#10b981" },
    ],
    card_lanes: {},
    card_colors: {},
    excluded_scene_ids: [],
    compile_presets: [],
    revision: {
      enabled: false,
      active_set_id: "rev-blue",
      sets: DEFAULT_REVISION_SETS.map((s) => ({ ...s })),
      revised_blocks: {},
      pages_locked: false,
      locked_page_map: {},
      omitted_scene_ids: [],
    },
    session_target_words: 1000,
    custom_dictionary: [],
  };
}
