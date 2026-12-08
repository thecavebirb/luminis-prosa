import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  ArrowUpRight,
  Copy,
  GripVertical,
  Minus,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import { subscribeImageCache } from "../canvas/imageCache";
import { renderPanelThumbnail } from "../canvas/strokeEngine";
import {
  boardActions,
  flattenPanels,
  formatTimecode,
  getTotalFrames,
  useBoardStore,
} from "../store/useBoardStore";
import type { FlattenedPanel, Panel } from "../types/board";
import { ContextMenu, type ContextMenuEntry } from "./ContextMenu";

const SCENE_COLORS = ["#3b82f6", "#14b8a6", "#a855f7", "#f59e0b", "#ec4899"];

type WallGroupMode = "scene" | "flat";
type WallCardSize = "sm" | "md" | "lg";

const CARD_MIN_WIDTH: Record<WallCardSize, number> = {
  sm: 230,
  md: 296,
  lg: 380,
};

interface WallPanelThumbProps {
  panel: Panel;
  projectWidth: number;
  projectHeight: number;
}

function WallPanelThumb({
  panel,
  projectWidth,
  projectHeight,
}: WallPanelThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbW = 480;
  const thumbH = Math.max(
    120,
    Math.round((thumbW * projectHeight) / Math.max(1, projectWidth))
  );

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderPanelThumbnail(canvas, panel, projectWidth, projectHeight);
    };
    draw();
    return subscribeImageCache(draw);
  }, [panel, panel.layers, projectWidth, projectHeight, thumbW, thumbH]);

  return (
    <canvas
      ref={canvasRef}
      width={thumbW}
      height={thumbH}
      className="wall-thumb-canvas"
    />
  );
}

interface WallViewProps {
  onExportPanel?: (panelId: string) => void;
}

export function WallView({ onExportPanel }: WallViewProps) {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);

  const [groupMode, setGroupMode] = useState<WallGroupMode>("scene");
  const [cardSize, setCardSize] = useState<WallCardSize>("md");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    panelId: string;
    side: "before" | "after";
  } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    entries: ContextMenuEntry[];
  } | null>(null);

  const flattened = useMemo(() => flattenPanels(project), [project]);
  const totalFrames = useMemo(() => getTotalFrames(project), [project]);
  const fps = Math.max(1, project.fps);
  const canDeletePanel = flattened.length > 1;

  const sceneColorMap = useMemo(() => {
    const map = new Map<string, string>();
    project.scenes.forEach((sc, idx) => {
      map.set(sc.id, SCENE_COLORS[idx % SCENE_COLORS.length]);
    });
    return map;
  }, [project.scenes]);

  const flattenedByScene = useMemo(() => {
    const map = new Map<string, FlattenedPanel[]>();
    for (const entry of flattened) {
      const list = map.get(entry.sceneId) ?? [];
      list.push(entry);
      map.set(entry.sceneId, list);
    }
    return map;
  }, [flattened]);

  const openPanelInTimeline = (panelId: string) => {
    boardActions.selectPanel(panelId, true);
    boardActions.setWorkspaceView("timeline");
  };

  const openPanelContextMenu = (
    e: React.MouseEvent,
    entry: FlattenedPanel
  ) => {
    e.preventDefault();
    e.stopPropagation();
    boardActions.selectPanel(entry.panel.id, true);
    const entries: ContextMenuEntry[] = [
      {
        label: "Draw in Timeline View",
        shortcut: "Dbl-Click",
        onSelect: () => openPanelInTimeline(entry.panel.id),
      },
      { type: "separator" },
      {
        label: "Insert Panel Before",
        onSelect: () =>
          boardActions.insertPanelRelative(entry.panel.id, "before"),
      },
      {
        label: "Insert Panel After",
        onSelect: () =>
          boardActions.insertPanelRelative(entry.panel.id, "after"),
      },
      {
        label: "Duplicate Panel",
        onSelect: () => boardActions.duplicatePanelById(entry.panel.id),
      },
      {
        label: "Export Panel (PNG/JPG)...",
        onSelect: () => onExportPanel?.(entry.panel.id),
      },
      { type: "separator" },
      {
        label: "Start New Scene Here",
        onSelect: () => boardActions.splitSceneAtPanel(entry.panel.id),
      },
      {
        label: "Delete Panel",
        danger: true,
        disabled: !canDeletePanel,
        onSelect: () => boardActions.deletePanel(entry.panel.id),
      },
    ];
    setCtxMenu({ x: e.clientX, y: e.clientY, entries });
  };

  const renderPanelCard = (entry: FlattenedPanel) => {
    const { panel } = entry;
    const isSelected = panel.id === activePanelId;
    const sceneColor = sceneColorMap.get(entry.sceneId) ?? SCENE_COLORS[0];
    const isDragging = draggedId === panel.id;
    const isDropBefore =
      dropTarget?.panelId === panel.id && dropTarget.side === "before";
    const isDropAfter =
      dropTarget?.panelId === panel.id && dropTarget.side === "after";
    const secLabel = (panel.durationFrames / fps).toFixed(1);
    const hasCamera = panel.cameraKeyframes.length > 0;

    return (
      <article
        key={panel.id}
        className={`wall-card ${isSelected ? "is-selected" : ""} ${isDragging ? "is-dragging" : ""} ${isDropBefore ? "is-drop-before" : ""} ${isDropAfter ? "is-drop-after" : ""}`}
        draggable
        onClick={() => boardActions.selectPanel(panel.id, true)}
        onContextMenu={(e) => openPanelContextMenu(e, entry)}
        onDragStart={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            target &&
            (target.tagName === "INPUT" ||
              target.tagName === "TEXTAREA" ||
              target.isContentEditable)
          ) {
            e.preventDefault();
            return;
          }
          setDraggedId(panel.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", panel.id);
        }}
        onDragOver={(e) => {
          if (!draggedId || draggedId === panel.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          const side: "before" | "after" =
            e.clientX < rect.left + rect.width * 0.5 ? "before" : "after";
          if (
            dropTarget?.panelId !== panel.id ||
            dropTarget.side !== side
          ) {
            setDropTarget({ panelId: panel.id, side });
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            if (dropTarget?.panelId === panel.id) {
              setDropTarget(null);
            }
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const fromId = draggedId || e.dataTransfer.getData("text/plain");
          const side = dropTarget?.side ?? "after";
          if (fromId && fromId !== panel.id) {
            boardActions.reorderPanel(fromId, panel.id, side);
          }
          setDraggedId(null);
          setDropTarget(null);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDropTarget(null);
        }}
      >
        {/* Top strip: Drag grip, Scene/Panel ID, Hover actions */}
        <div className="wall-card-top">
          <div className="wall-card-id">
            <span className="wall-card-grip" title="Drag to reorder panel">
              <GripVertical size={13} />
            </span>
            <span
              className="wall-scene-dot"
              style={{ backgroundColor: sceneColor }}
              aria-hidden="true"
            />
            {groupMode === "flat" && (
              <span className="wall-scene-tag">SC {entry.sceneNumber}</span>
            )}
            <span className="wall-panel-num">P{panel.name}</span>
            <span className="wall-shot-index">#{entry.index + 1}</span>
          </div>

          <div
            className="wall-card-actions"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="icon-btn wall-action-btn"
              title="Open Panel in Timeline View"
              aria-label="Open Panel in Timeline View"
              onClick={() => openPanelInTimeline(panel.id)}
            >
              <ArrowUpRight size={13} />
            </button>
            <button
              type="button"
              className="icon-btn wall-action-btn"
              title="Insert Panel After"
              aria-label="Insert Panel After"
              onClick={() => boardActions.insertPanelRelative(panel.id, "after")}
            >
              <Plus size={13} />
            </button>
            <button
              type="button"
              className="icon-btn wall-action-btn"
              title="Duplicate Panel"
              aria-label="Duplicate Panel"
              onClick={() => boardActions.duplicatePanelById(panel.id)}
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="icon-btn wall-action-btn danger"
              title="Delete Panel"
              aria-label="Delete Panel"
              disabled={!canDeletePanel}
              onClick={() => boardActions.deletePanel(panel.id)}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        {/* Aspect-matched live artwork thumbnail */}
        <div
          className="wall-card-thumb"
          style={{
            aspectRatio: `${project.resolution.width} / ${project.resolution.height}`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            openPanelInTimeline(panel.id);
          }}
          title="Double-click to draw on this panel"
        >
          <WallPanelThumb
            panel={panel}
            projectWidth={project.resolution.width}
            projectHeight={project.resolution.height}
          />
          <div className="wall-thumb-badges">
            {hasCamera ? (
              <span className="wall-thumb-pill is-cam">
                <Video size={10} />
                <span>{panel.cameraKeyframes.length} KF</span>
              </span>
            ) : (
              <span />
            )}
            <span className="wall-thumb-pill">
              {panel.durationFrames}f · {secLabel}s
            </span>
          </div>
        </div>

        {/* Inline Action & Dialogue notes (Prosa card-style) */}
        <div
          className="wall-card-body"
          onClick={(e) => e.stopPropagation()}
        >
          <textarea
            className="wall-card-action"
            rows={2}
            placeholder="Action / visual beat..."
            aria-label={`Panel ${panel.name} Action Notes`}
            value={panel.actionNotes}
            onFocus={() => boardActions.selectPanel(panel.id, true)}
            onChange={(e) =>
              boardActions.updatePanelMeta(panel.id, {
                actionNotes: e.target.value,
              })
            }
          />
          <textarea
            className="wall-card-dialogue"
            rows={2}
            placeholder="Dialogue..."
            aria-label={`Panel ${panel.name} Dialogue`}
            value={panel.dialogue}
            onFocus={() => boardActions.selectPanel(panel.id, true)}
            onChange={(e) =>
              boardActions.updatePanelMeta(panel.id, {
                dialogue: e.target.value,
              })
            }
          />
        </div>

        {/* Card footer: Camera note + Duration stepper */}
        <div
          className="wall-card-foot"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="wall-cam-note-wrap">
            <Video size={11} className="wall-cam-icon" />
            <input
              type="text"
              className="wall-cam-note-input"
              placeholder="Camera note..."
              aria-label={`Panel ${panel.name} Camera Note`}
              value={panel.cameraNotes}
              onFocus={() => boardActions.selectPanel(panel.id, true)}
              onChange={(e) =>
                boardActions.updatePanelMeta(panel.id, {
                  cameraNotes: e.target.value,
                })
              }
            />
          </div>

          <div className="wall-dur-stepper" title="Panel Duration (frames)">
            <button
              type="button"
              aria-label="Shorten panel duration"
              onClick={() =>
                boardActions.setPanelDuration(
                  panel.id,
                  Math.max(4, panel.durationFrames - 6),
                  true
                )
              }
            >
              <Minus size={10} />
            </button>
            <input
              type="number"
              min={4}
              max={600}
              value={panel.durationFrames}
              aria-label={`Panel ${panel.name} duration frames`}
              onFocus={() => boardActions.selectPanel(panel.id, true)}
              onChange={(e) =>
                boardActions.setPanelDuration(
                  panel.id,
                  Math.max(4, Number(e.target.value) || 4),
                  true
                )
              }
            />
            <button
              type="button"
              aria-label="Extend panel duration"
              onClick={() =>
                boardActions.setPanelDuration(
                  panel.id,
                  panel.durationFrames + 6,
                  true
                )
              }
            >
              <Plus size={10} />
            </button>
          </div>
        </div>
      </article>
    );
  };

  const gridStyle = {
    "--wall-card-min": `${CARD_MIN_WIDTH[cardSize]}px`,
  } as CSSProperties;

  return (
    <main className="wall-stage" onClick={() => setCtxMenu(null)}>
      <div className="wall-toolbar">
        <div className="wall-toolbar-left">
          <div className="pill-split-group">
            <button
              type="button"
              className="tl-btn primary"
              onClick={() => boardActions.addPanelAfterActive()}
            >
              <Plus size={13} />
              <span>Panel</span>
            </button>
            <span className="pill-split-div" aria-hidden="true" />
            <button
              type="button"
              className="tl-btn"
              onClick={() => boardActions.addSceneAfterActive()}
            >
              <Plus size={13} />
              <span>Scene</span>
            </button>
          </div>

          <div
            className="seg-control seg-sliding compact"
            role="group"
            aria-label="Wall Grouping"
            style={
              {
                "--seg-count": 2,
                "--seg-idx": groupMode === "scene" ? 0 : 1,
              } as CSSProperties
            }
          >
            <span className="segmented-thumb" aria-hidden="true" />
            <button
              type="button"
              className={groupMode === "scene" ? "is-active" : ""}
              onClick={() => setGroupMode("scene")}
            >
              By Scene
            </button>
            <button
              type="button"
              className={groupMode === "flat" ? "is-active" : ""}
              onClick={() => setGroupMode("flat")}
            >
              All Panels
            </button>
          </div>

          <div
            className="seg-control seg-sliding compact wall-size-seg"
            role="group"
            aria-label="Card Size"
            style={
              {
                "--seg-count": 3,
                "--seg-idx":
                  cardSize === "sm" ? 0 : cardSize === "md" ? 1 : 2,
              } as CSSProperties
            }
          >
            <span className="segmented-thumb" aria-hidden="true" />
            <button
              type="button"
              className={cardSize === "sm" ? "is-active" : ""}
              title="Compact Cards"
              onClick={() => setCardSize("sm")}
            >
              S
            </button>
            <button
              type="button"
              className={cardSize === "md" ? "is-active" : ""}
              title="Medium Cards"
              onClick={() => setCardSize("md")}
            >
              M
            </button>
            <button
              type="button"
              className={cardSize === "lg" ? "is-active" : ""}
              title="Large Pitch Cards"
              onClick={() => setCardSize("lg")}
            >
              L
            </button>
          </div>
        </div>

        <div className="wall-toolbar-right">
          <span className="wall-telemetry-pill">
            {project.scenes.length}{" "}
            {project.scenes.length === 1 ? "scene" : "scenes"} ·{" "}
            {flattened.length}{" "}
            {flattened.length === 1 ? "panel" : "panels"} ·{" "}
            {formatTimecode(totalFrames, fps)}
          </span>
          <span className="wall-hint-text">
            Drag to reorder · Double-click art to draw
          </span>
        </div>
      </div>

      <div className="wall-scroll">
        {groupMode === "scene" ? (
          <div className="wall-scenes-stack">
            {project.scenes.map((scene, sceneIdx) => {
              const sceneEntries = flattenedByScene.get(scene.id) ?? [];
              const sceneFrames = sceneEntries.reduce(
                (acc, item) => acc + item.panel.durationFrames,
                0
              );
              const sceneColor =
                SCENE_COLORS[sceneIdx % SCENE_COLORS.length];

              return (
                <section key={scene.id} className="wall-scene-section">
                  <div className="wall-scene-header">
                    <div className="wall-scene-header-left">
                      <span
                        className="wall-scene-badge"
                        style={{
                          borderColor: `color-mix(in srgb, ${sceneColor} 45%, transparent)`,
                          backgroundColor: `color-mix(in srgb, ${sceneColor} 14%, transparent)`,
                          color: sceneColor,
                        }}
                      >
                        SC {scene.number}
                      </span>
                      <input
                        type="text"
                        className="wall-scene-heading-input"
                        value={scene.heading}
                        aria-label={`Scene ${scene.number} Heading`}
                        onChange={(e) =>
                          boardActions.updateSceneMeta(scene.id, {
                            heading: e.target.value,
                          })
                        }
                      />
                    </div>

                    <div className="wall-scene-header-right">
                      <span className="wall-scene-meta">
                        {sceneEntries.length}{" "}
                        {sceneEntries.length === 1 ? "panel" : "panels"} ·{" "}
                        {(sceneFrames / fps).toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        className="tl-btn"
                        onClick={() => boardActions.addPanelToScene(scene.id)}
                      >
                        <Plus size={12} />
                        <span>Panel</span>
                      </button>
                    </div>
                  </div>

                  <div className="wall-grid" style={gridStyle}>
                    {sceneEntries.map((entry) => renderPanelCard(entry))}
                    <button
                      type="button"
                      className="wall-card-add-ghost"
                      onClick={() => boardActions.addPanelToScene(scene.id)}
                    >
                      <Plus size={18} />
                      <span>Add Panel</span>
                    </button>
                  </div>
                </section>
              );
            })}

            <button
              type="button"
              className="wall-add-scene-ghost"
              onClick={() => boardActions.addSceneAfterActive()}
            >
              <Plus size={15} />
              <span>Add New Scene</span>
            </button>
          </div>
        ) : (
          <div className="wall-flat-wrap">
            <div className="wall-grid" style={gridStyle}>
              {flattened.map((entry) => renderPanelCard(entry))}
              <button
                type="button"
                className="wall-card-add-ghost"
                onClick={() => boardActions.addPanelAfterActive()}
              >
                <Plus size={18} />
                <span>Add Panel</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          entries={ctxMenu.entries}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </main>
  );
}
