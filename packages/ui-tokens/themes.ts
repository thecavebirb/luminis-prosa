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

export function parseThemePref(
  raw?: string | null,
  fallbackMode: ThemeColorScheme = "light"
): {
  palette: ThemePaletteId;
  mode: ThemeColorScheme;
} {
  const s = (raw || `default:${fallbackMode}`).trim();
  if (s === "daylight" || s === "light") return { palette: "default", mode: "light" };
  if (s === "sepia") return { palette: "sepia-ink", mode: "light" };
  if (s === "dark") return { palette: "default", mode: "dark" };
  if (s === "system") return { palette: "default", mode: "system" };
  if (s.includes(":")) {
    const [p, m] = s.split(":");
    const palette: ThemePaletteId = PALETTE_SET.has(p)
      ? (p as ThemePaletteId)
      : "default";
    const mode: ThemeColorScheme =
      m === "light" || m === "dark" || m === "system" ? m : fallbackMode;
    return { palette, mode };
  }
  const found = THEME_PALETTES.find((t) => t.id === s);
  if (found) return { palette: found.id, mode: found.defaultMode };
  return { palette: "default", mode: fallbackMode };
}

export function formatThemePref(
  palette: ThemePaletteId,
  mode: ThemeColorScheme
): string {
  return `${palette}:${mode}`;
}

export function applyThemeToDocument(
  theme: ThemeMode,
  fallbackMode: ThemeColorScheme = "light"
): "light" | "dark" {
  const { palette, mode } = parseThemePref(theme, fallbackMode);
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effectiveScheme: "light" | "dark" =
    mode === "system" ? (prefersDark ? "dark" : "light") : mode;

  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-palette", palette);
    document.documentElement.setAttribute("data-color-scheme", effectiveScheme);
    document.documentElement.setAttribute("data-theme", effectiveScheme);
  }
  return effectiveScheme;
}
