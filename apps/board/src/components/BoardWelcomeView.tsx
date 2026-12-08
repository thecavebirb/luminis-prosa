import { useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  FileArchive,
  Film,
  FolderOpen,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { FPS_PRESETS, RESOLUTION_PRESETS } from "../project/projectPresets";
import { useBoardStore } from "../store/useBoardStore";
import type { RecentBoardProject } from "../types/board";
import { BoardLogo } from "./BoardLogo";

interface BoardWelcomeViewProps {
  onCreateProject: (spec: {
    title: string;
    width: number;
    height: number;
    fps: number;
  }) => void;
  onOpenSample: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onOpenRecent: (project: RecentBoardProject) => void;
  onRemoveRecent: (project: RecentBoardProject) => void;
  onOpenSettings: () => void;
}

export function BoardWelcomeView({
  onCreateProject,
  onOpenSample,
  onOpenFile,
  onOpenFolder,
  onOpenRecent,
  onRemoveRecent,
  onOpenSettings,
}: BoardWelcomeViewProps) {
  const recentProjects = useBoardStore((s) => s.recentProjects);

  const [title, setTitle] = useState("Untitled Storyboard");
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [fps, setFps] = useState(24);

  const handleCreate = () => {
    onCreateProject({
      title: title.trim() || "Untitled Storyboard",
      width: Math.max(320, Math.min(7680, Math.round(width) || 1920)),
      height: Math.max(240, Math.min(4320, Math.round(height) || 1080)),
      fps: Math.max(1, Math.min(120, Number(fps) || 24)),
    });
  };

  return (
    <div className="welcome-view">
      <div className="welcome-editorial">
        <div className="welcome-main-col">
          <div className="welcome-heading-group">
            <h1>
              <BoardLogo size={26} />
              <span>Luminis Board</span>
            </h1>
            <p>
              Vector storyboard &amp; animatics studio. Packs{" "}
              <code>timeline.otio</code>, layered vector panels, and assets into
              a single portable <code>.lboard</code> file.
            </p>
          </div>

          <div className="welcome-primary-pair">
            <button
              type="button"
              className="welcome-hero-btn is-primary"
              onClick={handleCreate}
            >
              <div className="welcome-hero-top">
                <Plus size={18} />
                <ArrowRight size={14} className="welcome-arrow" />
              </div>
              <strong>New Storyboard</strong>
              <span>
                {width}×{height} · {fps} fps · Blank Canvas
              </span>
            </button>

            <button
              type="button"
              className="welcome-hero-btn"
              onClick={onOpenFile}
            >
              <div className="welcome-hero-top">
                <FileArchive size={18} />
                <ArrowRight size={14} className="welcome-arrow" />
              </div>
              <strong>Open Project (.lboard)</strong>
              <span>Open a .lboard package or .json backup</span>
            </button>
          </div>

          {/* Customizable New Project Specs + Presets */}
          <div className="welcome-specs-card">
            <div className="welcome-specs-row">
              <label className="welcome-spec-label" htmlFor="welcome-proj-title">
                Project Title
              </label>
              <input
                id="welcome-proj-title"
                type="text"
                className="text-input welcome-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreate();
                }}
              />
            </div>

            <div className="welcome-specs-group">
              <div className="welcome-specs-head">
                <span className="welcome-spec-label">Resolution</span>
                <div className="welcome-custom-dims">
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    step={10}
                    value={width}
                    aria-label="Custom Canvas Width"
                    onChange={(e) =>
                      setWidth(Math.max(320, Number(e.target.value) || 320))
                    }
                  />
                  <span>×</span>
                  <input
                    type="number"
                    min={240}
                    max={4320}
                    step={10}
                    value={height}
                    aria-label="Custom Canvas Height"
                    onChange={(e) =>
                      setHeight(Math.max(240, Number(e.target.value) || 240))
                    }
                  />
                  <button
                    type="button"
                    className="tl-btn is-icon-only"
                    title="Swap Width and Height"
                    aria-label="Swap Width and Height"
                    onClick={() => {
                      const prevW = width;
                      setWidth(height);
                      setHeight(prevW);
                    }}
                  >
                    <ArrowLeftRight size={11} />
                  </button>
                </div>
              </div>
              <div className="settings-pill-row">
                {RESOLUTION_PRESETS.map((r) => {
                  const active = width === r.width && height === r.height;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={`opt-toggle-btn ${active ? "is-active" : ""}`}
                      onClick={() => {
                        setWidth(r.width);
                        setHeight(r.height);
                      }}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="welcome-specs-group">
              <div className="welcome-specs-head">
                <span className="welcome-spec-label">Frame Rate</span>
                <div className="welcome-custom-fps">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    step="any"
                    value={fps}
                    aria-label="Custom Frame Rate"
                    onChange={(e) =>
                      setFps(Math.max(1, Math.min(120, Number(e.target.value) || 24)))
                    }
                  />
                  <span>fps</span>
                </div>
              </div>
              <div className="settings-pill-row">
                {FPS_PRESETS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`opt-toggle-btn ${Math.abs(fps - f) < 0.001 ? "is-active" : ""}`}
                    onClick={() => setFps(f)}
                  >
                    {f} fps
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="welcome-secondary-row">
            <button
              type="button"
              className="tl-btn"
              onClick={onOpenFolder}
            >
              <FolderOpen size={13} />
              <span>Open Unpacked Folder</span>
            </button>
            <button
              type="button"
              className="tl-btn"
              onClick={onOpenSettings}
            >
              <SlidersHorizontal size={13} />
              <span>Appearance &amp; Theme</span>
            </button>
          </div>

          <div className="welcome-samples-row">
            <span>Or explore a demo:</span>
            <button
              type="button"
              className="welcome-text-link"
              onClick={onOpenSample}
            >
              <Film size={12} />
              <span>Sequence 01 — The Ridge (Sample Storyboard)</span>
            </button>
          </div>
        </div>

        <aside className="welcome-recent-col" aria-label="Recent Storyboards">
          <div className="welcome-recent-title">Recent Storyboards</div>
          {recentProjects.length === 0 ? (
            <div className="welcome-recent-empty">
              Saved <code>.lboard</code> projects appear here. Press{" "}
              <kbd>Ctrl+S</kbd> in the studio to save a single{" "}
              <code>.lboard</code> file containing <code>timeline.otio</code>{" "}
              and all panel layers.
            </div>
          ) : (
            <div className="welcome-recent-list">
              {recentProjects.map((rp) => {
                const key =
                  rp.filePath ??
                  rp.handleKey ??
                  `${rp.id}-${rp.folderName ?? ""}-${rp.savedAt}`;
                const displayPath = rp.filePath ?? rp.folderName;
                return (
                  <div key={key} className="welcome-recent-row">
                    <button
                      type="button"
                      className="welcome-recent-item"
                      title={displayPath ?? "Open .lboard project"}
                      onClick={() => onOpenRecent(rp)}
                    >
                      <div className="welcome-recent-name">{rp.title}</div>
                      <div className="welcome-recent-meta">
                        {rp.resolution.width}×{rp.resolution.height} · {rp.fps}{" "}
                        fps · {rp.panelCount}{" "}
                        {rp.panelCount === 1 ? "panel" : "panels"}
                        {rp.sourceKind === "folder" ? " · Folder" : ""}
                      </div>
                      {displayPath && (
                        <div className="welcome-recent-path">{displayPath}</div>
                      )}
                    </button>
                    <button
                      type="button"
                      className="welcome-recent-remove"
                      title="Remove from recent list"
                      aria-label={`Remove ${rp.title} from recent storyboards`}
                      onClick={() => onRemoveRecent(rp)}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
