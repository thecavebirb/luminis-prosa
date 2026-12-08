import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Keyboard,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import {
  LUMINIS_GITHUB_REPO,
  formatBytes,
} from "@luminis/ui-tokens/updater";
import type { AppUpdaterState } from "../hooks/useAppUpdater";
import { FPS_PRESETS, RESOLUTION_PRESETS } from "../project/projectPresets";
import {
  THEME_PALETTES,
  formatThemePref,
  parseThemePref,
  type ThemeColorScheme,
  type ThemePaletteId,
} from "@luminis/ui-tokens/themes";
import {
  boardActions,
  useBoardStore,
  type WorkspacePresetId,
} from "../store/useBoardStore";

export type SettingsTab = "appearance" | "project" | "updates" | "shortcuts";

interface BoardSettingsModalProps {
  initialTab?: SettingsTab;
  updater: AppUpdaterState;
  onClose: () => void;
}

const SHORTCUT_GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: "Tools & Spring-Loaded",
    items: [
      ["V (or hold)", "Select & Move Vector Strokes"],
      ["B", "Vector Brush"],
      ["U", "Shape Tools (Rect / Ellipse / Arrow)"],
      ["E (or hold)", "Vector Eraser"],
      ["I (or hold Alt)", "Eyedropper Color Picker"],
      ["C", "Camera Frame & Keyframes"],
      ["H / Space+Drag / Mid-Drag", "Pan Canvas"],
      ["R / Shift+Mid-Drag", "Rotate Canvas View"],
    ],
  },
  {
    title: "Brush & View",
    items: [
      ["[  /  ]", "Brush Size -/+ (Shift: ±10px)"],
      ["1 – 9, 0", "Brush Opacity 10% – 100%"],
      ["Shift + Drag", "Straight Line / Lock Axis"],
      ["F", "Flip / Mirror Canvas View"],
      ["Ctrl+0  /  Ctrl+1", "Fit Artboard / 100% Zoom"],
      ["Shift+0", "Reset Zoom, Rotation & Flip"],
      ["Tab", "Toggle Stage / Camera View"],
      ["O (Hold button)", "Onion Skin (Hold: Settings)"],
      ["G  /  Shift+G", "Safe Frames / Rule of Thirds"],
    ],
  },
  {
    title: "Editing",
    items: [
      ["Ctrl+Z / Ctrl+Shift+Z", "Undo / Redo"],
      ["Ctrl+X / C / V / D", "Cut / Copy / Paste / Duplicate"],
      ["Ctrl+A  /  Esc", "Select All / Deselect"],
      ["Arrow Keys", "Nudge Strokes (Shift: 16px)"],
      ["Del / Backspace", "Delete Selected Strokes"],
    ],
  },
  {
    title: "Timeline, Workspace & Settings",
    items: [
      ["Ctrl+S / Ctrl+O", "Save / Open .lboard Project"],
      ["Ctrl+E", "Export PDF, MP4, or Panels"],
      ["Shift+W", "Toggle Timeline / Wall View"],
      ["Space (tap)", "Play / Pause Preview"],
      ["J / K / L", "Shuttle Reverse / Pause / Forward"],
      ["← / →  |  , / .", "Step 1f  |  Prev / Next Panel"],
      ["Ctrl+B", "Split Panel at Playhead"],
      ["F6 / Shift+K", "Toggle Camera Keyframe"],
      ["M", "Add Marker at Playhead"],
      ["Shift+T / I / L", "Toggle Timeline / Inspector / Rail"],
      ["Shift+Tab", "Minimal Focus Mode"],
      ["Ctrl+,  /  ?", "Settings  /  Shortcuts"],
    ],
  },
];

export function BoardSettingsModal({
  initialTab = "appearance",
  updater,
  onClose,
}: BoardSettingsModalProps) {
  const project = useBoardStore((s) => s.project);
  const theme = useBoardStore((s) => s.theme);
  const layout = useBoardStore((s) => s.layout);

  const [tab, setTab] = useState<SettingsTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const parsedTheme = parseThemePref(theme, "dark");
  const previewIsDark =
    parsedTheme.mode === "dark" ||
    (parsedTheme.mode === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const selectPalette = (p: ThemePaletteId) => {
    boardActions.setTheme(formatThemePref(p, parsedTheme.mode));
  };

  const selectColorMode = (m: ThemeColorScheme) => {
    boardActions.setTheme(formatThemePref(parsedTheme.palette, m));
  };

  const modeIdx =
    parsedTheme.mode === "light" ? 0 : parsedTheme.mode === "dark" ? 1 : 2;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Studio Settings"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="settings-header-title">
            <SlidersHorizontal size={15} className="brand-icon" />
            <span>Studio Settings</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close settings"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="settings-modal-body">
          <nav className="settings-nav" aria-label="Settings sections">
            <button
              type="button"
              className={tab === "appearance" ? "is-active" : ""}
              onClick={() => setTab("appearance")}
            >
              <Palette size={14} />
              <span>Appearance</span>
            </button>
            <button
              type="button"
              className={tab === "project" ? "is-active" : ""}
              onClick={() => setTab("project")}
            >
              <Film size={14} />
              <span>Project</span>
            </button>
            <button
              type="button"
              className={tab === "updates" ? "is-active" : ""}
              onClick={() => setTab("updates")}
            >
              <ArrowUpCircle size={14} />
              <span>Updates</span>
              {updater.status === "available" && (
                <span className="update-nav-dot" aria-label="Update available" />
              )}
            </button>
            <button
              type="button"
              className={tab === "shortcuts" ? "is-active" : ""}
              onClick={() => setTab("shortcuts")}
            >
              <Keyboard size={14} />
              <span>Shortcuts</span>
            </button>
          </nav>

          <div className="settings-content">
            {/* ---- APPEARANCE & WORKSPACE ---- */}
            {tab === "appearance" && (
              <div key="appearance" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Color Mode</div>
                      <div className="settings-block-sub">
                        Shared across Luminis Prosa and Board
                      </div>
                    </div>
                    <div
                      className="seg-control seg-sliding"
                      style={
                        {
                          "--seg-count": 3,
                          "--seg-idx": modeIdx,
                        } as CSSProperties
                      }
                    >
                      <span className="segmented-thumb" aria-hidden="true" />
                      <button
                        type="button"
                        className={parsedTheme.mode === "light" ? "is-active" : ""}
                        onClick={() => selectColorMode("light")}
                      >
                        <Sun size={12} />
                        <span>Light</span>
                      </button>
                      <button
                        type="button"
                        className={parsedTheme.mode === "dark" ? "is-active" : ""}
                        onClick={() => selectColorMode("dark")}
                      >
                        <Moon size={12} />
                        <span>Dark</span>
                      </button>
                      <button
                        type="button"
                        className={parsedTheme.mode === "system" ? "is-active" : ""}
                        onClick={() => selectColorMode("system")}
                      >
                        <Monitor size={12} />
                        <span>System</span>
                      </button>
                    </div>
                  </div>

                  <div className="settings-palette-grid">
                    {THEME_PALETTES.map((p) => {
                      const active = parsedTheme.palette === p.id;
                      const swatches = previewIsDark
                        ? p.darkSwatches
                        : p.lightSwatches;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`theme-palette-option ${active ? "is-active" : ""}`}
                          onClick={() => selectPalette(p.id)}
                        >
                          <div className="theme-palette-left">
                            <div className="theme-swatch-strip">
                              {swatches.map((hex, idx) => (
                                <span
                                  key={idx}
                                  className="theme-swatch-dot"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <span>{p.label}</span>
                          </div>
                          {active && (
                            <Check size={13} className="theme-check" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="settings-block">
                  <div className="settings-block-row">
                    <div className="settings-block-title">Workspace Layout</div>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["storyboard", "Storyboard"],
                          ["drawing", "Drawing"],
                          ["animatic", "Animatic"],
                          ["minimal", "Minimal"],
                        ] as [WorkspacePresetId, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${layout.preset === id ? "is-active" : ""}`}
                          onClick={() => boardActions.applyWorkspacePreset(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-toggle-grid">
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={layout.showToolRail}
                        onChange={() =>
                          boardActions.togglePanelVisibility("showToolRail")
                        }
                      />
                      <span>Tool Rail (Shift+L)</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={layout.showInspector}
                        onChange={() =>
                          boardActions.togglePanelVisibility("showInspector")
                        }
                      />
                      <span>Inspector (Shift+I)</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={layout.showTimeline}
                        onChange={() =>
                          boardActions.togglePanelVisibility("showTimeline")
                        }
                      />
                      <span>Timeline (Shift+T)</span>
                    </label>
                  </div>

                  <div className="settings-block-row">
                    <span className="settings-block-title">UI Scale</span>
                    <div className="theme-scale-pills">
                      {[0.88, 1, 1.1, 1.2].map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          className={
                            Math.abs(layout.uiScale - sc) < 0.02
                              ? "is-active"
                              : ""
                          }
                          onClick={() =>
                            boardActions.updateLayout({ uiScale: sc })
                          }
                        >
                          {Math.round(sc * 100)}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---- PROJECT SPECS ---- */}
            {tab === "project" && (
              <div key="project" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-title">Project Specs</div>

                  <div className="meta-field">
                    <label className="field-label">Title</label>
                    <input
                      type="text"
                      className="text-input"
                      value={project.title}
                      onChange={(e) =>
                        boardActions.setProjectTitle(e.target.value)
                      }
                    />
                  </div>

                  <div className="meta-field">
                    <div className="settings-block-row">
                      <label className="field-label">
                        Canvas Resolution ({project.resolution.width}×
                        {project.resolution.height})
                      </label>
                      <div className="welcome-custom-dims">
                        <input
                          type="number"
                          min={320}
                          max={7680}
                          step={10}
                          value={project.resolution.width}
                          aria-label="Custom Width"
                          onChange={(e) =>
                            boardActions.setProjectResolution(
                              Number(e.target.value) || 320,
                              project.resolution.height
                            )
                          }
                        />
                        <span>×</span>
                        <input
                          type="number"
                          min={240}
                          max={4320}
                          step={10}
                          value={project.resolution.height}
                          aria-label="Custom Height"
                          onChange={(e) =>
                            boardActions.setProjectResolution(
                              project.resolution.width,
                              Number(e.target.value) || 240
                            )
                          }
                        />
                        <button
                          type="button"
                          className="tl-btn is-icon-only"
                          title="Swap Width and Height"
                          onClick={() =>
                            boardActions.setProjectResolution(
                              project.resolution.height,
                              project.resolution.width
                            )
                          }
                        >
                          <ArrowLeftRight size={11} />
                        </button>
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {RESOLUTION_PRESETS.map((r) => {
                        const active =
                          project.resolution.width === r.width &&
                          project.resolution.height === r.height;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`opt-toggle-btn ${active ? "is-active" : ""}`}
                            onClick={() =>
                              boardActions.setProjectResolution(
                                r.width,
                                r.height
                              )
                            }
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="meta-field">
                    <div className="settings-block-row">
                      <label className="field-label">
                        Frame Rate ({project.fps} fps)
                      </label>
                      <div className="welcome-custom-fps">
                        <input
                          type="number"
                          min={1}
                          max={120}
                          step="any"
                          value={project.fps}
                          aria-label="Custom FPS"
                          onChange={(e) =>
                            boardActions.setProjectFps(
                              Number(e.target.value) || 24
                            )
                          }
                        />
                        <span>fps</span>
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {FPS_PRESETS.map((fpsVal) => (
                        <button
                          key={fpsVal}
                          type="button"
                          className={`opt-toggle-btn ${Math.abs(project.fps - fpsVal) < 0.001 ? "is-active" : ""}`}
                          onClick={() => boardActions.setProjectFps(fpsVal)}
                        >
                          {fpsVal} fps
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ---- UPDATES ---- */}
            {tab === "updates" && (
              <div key="updates" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">
                        Luminis Board v{updater.currentVersion}
                      </div>
                      <div className="settings-block-sub">
                        Connected to GitHub Releases ({LUMINIS_GITHUB_REPO})
                      </div>
                    </div>
                    <button
                      type="button"
                      className="opt-toggle-btn"
                      disabled={
                        updater.status === "checking" ||
                        updater.status === "downloading" ||
                        updater.status === "installing"
                      }
                      onClick={() =>
                        void updater.checkNow({
                          silent: false,
                          showBanner: false,
                        })
                      }
                    >
                      {updater.status === "checking" ? (
                        <Loader2 size={12} className="update-spin" />
                      ) : (
                        <RefreshCw size={12} />
                      )}
                      <span>
                        {updater.status === "checking"
                          ? "Checking..."
                          : "Check for Updates"}
                      </span>
                    </button>
                  </div>

                  <label className="pop-check-row">
                    <input
                      type="checkbox"
                      checked={updater.autoCheck}
                      onChange={(e) => updater.setAutoCheck(e.target.checked)}
                    />
                    <span>Automatically check GitHub Releases on startup</span>
                  </label>

                  <div className="update-meta-row">
                    <span>
                      {updater.lastCheckedAt
                        ? `Last checked ${new Date(updater.lastCheckedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                        : "Not checked yet this session"}
                    </span>
                    <button
                      type="button"
                      className="update-link-btn"
                      onClick={updater.openReleasesPage}
                    >
                      <span>View Releases on GitHub</span>
                      <ExternalLink size={11} />
                    </button>
                  </div>
                </div>

                {updater.status === "up-to-date" && (
                  <div className="settings-block update-status-card is-ok">
                    <div className="update-status-head">
                      <CheckCircle2 size={15} className="update-ok-icon" />
                      <strong>You are up to date</strong>
                    </div>
                    <div className="settings-block-sub">
                      Luminis Board v{updater.currentVersion} is the latest release.
                      {updater.note ? ` ${updater.note}` : ""}
                    </div>
                  </div>
                )}

                {updater.status === "error" && updater.error && (
                  <div className="settings-block update-status-card is-error">
                    <div className="update-status-head">
                      <AlertCircle size={15} className="update-err-icon" />
                      <strong>Update check failed</strong>
                    </div>
                    <div className="settings-block-sub">{updater.error}</div>
                  </div>
                )}

                {updater.updateInfo && (
                  <div className="settings-block update-status-card is-available">
                    <div className="settings-block-row">
                      <div>
                        <div className="settings-block-title">
                          Version {updater.updateInfo.version} Available
                        </div>
                        <div className="settings-block-sub">
                          {updater.updateInfo.mode === "native"
                            ? "Signed installer ready for in-app update"
                            : "Available to download from GitHub Releases"}
                          {updater.updateInfo.date
                            ? ` · ${new Date(updater.updateInfo.date).toLocaleDateString()}`
                            : ""}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="update-btn-primary"
                        disabled={
                          updater.status === "downloading" ||
                          updater.status === "installing"
                        }
                        onClick={() => void updater.installOrDownload()}
                      >
                        {updater.status === "downloading" ||
                        updater.status === "installing" ? (
                          <Loader2 size={13} className="update-spin" />
                        ) : updater.updateInfo.mode === "native" ? (
                          <Download size={13} />
                        ) : (
                          <ExternalLink size={13} />
                        )}
                        <span>
                          {updater.status === "installing"
                            ? "Restarting..."
                            : updater.status === "downloading"
                              ? "Downloading..."
                              : updater.updateInfo.mode === "native"
                                ? "Install & Restart"
                                : "Open GitHub Release"}
                        </span>
                      </button>
                    </div>

                    {(updater.status === "downloading" ||
                      updater.status === "installing") && (
                      <div className="update-progress-wrap">
                        <div className="update-progress-track">
                          <div
                            className={`update-progress-fill ${updater.progress === null ? "is-indeterminate" : ""}`}
                            style={
                              updater.progress !== null
                                ? { width: `${updater.progress}%` }
                                : undefined
                            }
                          />
                        </div>
                        <div className="update-progress-meta">
                          <span>
                            {updater.status === "installing"
                              ? "Applying update and restarting Luminis Board..."
                              : updater.progress !== null
                                ? `Downloading package... ${updater.progress}%`
                                : "Downloading package..."}
                          </span>
                          {updater.totalBytes ? (
                            <span>
                              {formatBytes(updater.downloadedBytes)} /{" "}
                              {formatBytes(updater.totalBytes)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {updater.updateInfo.notes && (
                      <pre className="update-notes-box">
                        {updater.updateInfo.notes}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ---- KEYBOARD SHORTCUTS ---- */}
            {tab === "shortcuts" && (
              <div key="shortcuts" className="settings-stack">
                <div className="shortcuts-grid compact">
                  {SHORTCUT_GROUPS.map((group) => (
                    <div key={group.title} className="shortcut-group">
                      <h3>{group.title}</h3>
                      <div className="shortcut-rows">
                        {group.items.map(([keys, desc]) => (
                          <div key={keys} className="shortcut-row">
                            <span>{desc}</span>
                            <kbd>{keys}</kbd>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
