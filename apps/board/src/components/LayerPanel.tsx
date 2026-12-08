import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from "lucide-react";
import { pickImageForCanvas } from "../project/imageImport";
import {
  boardActions,
  flattenPanels,
  useBoardStore,
} from "../store/useBoardStore";
import { ContextMenu, type ContextMenuEntry } from "./ContextMenu";

export function LayerPanel() {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    entries: ContextMenuEntry[];
  } | null>(null);

  const activePanel = useMemo(() => {
    const flat = flattenPanels(project);
    return flat.find((f) => f.panel.id === activePanelId)?.panel ?? null;
  }, [project, activePanelId]);

  if (!activePanel) return null;

  const activeLayer =
    activePanel.layers.find((l) => l.id === activeLayerId) ?? null;

  const displayLayers = [...activePanel.layers].reverse();

  const commitRename = () => {
    if (editingLayerId) {
      boardActions.updateLayer(activePanel.id, editingLayerId, {
        name: draftName.trim(),
      });
    }
    setEditingLayerId(null);
  };

  const openLayerMenu = (
    e: React.MouseEvent,
    layerId: string,
    layerName: string,
    isTop: boolean,
    isBottom: boolean,
    strokeCount: number
  ) => {
    e.preventDefault();
    boardActions.selectLayer(layerId);
    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        {
          label: "Rename Layer",
          onSelect: () => {
            setEditingLayerId(layerId);
            setDraftName(layerName);
          },
        },
        {
          label: "Duplicate Layer",
          onSelect: () => boardActions.duplicateLayer(activePanel.id, layerId),
        },
        {
          label: "Merge Down",
          disabled: isBottom,
          onSelect: () => boardActions.mergeLayerDown(activePanel.id, layerId),
        },
        { type: "separator" },
        {
          label: "Move Up",
          disabled: isTop,
          onSelect: () => boardActions.moveLayer(activePanel.id, layerId, "up"),
        },
        {
          label: "Move Down",
          disabled: isBottom,
          onSelect: () =>
            boardActions.moveLayer(activePanel.id, layerId, "down"),
        },
        { type: "separator" },
        {
          label: "Clear Layer",
          disabled: strokeCount === 0,
          onSelect: () => boardActions.clearLayer(activePanel.id, layerId),
        },
        {
          label: "Delete Layer",
          danger: true,
          disabled: activePanel.layers.length <= 1,
          onSelect: () => boardActions.deleteLayer(activePanel.id, layerId),
        },
      ],
    });
  };

  return (
    <div className="inspector-section">
      <div className="section-toolbar">
        <span className="section-heading">Layer Stack</span>
        <div className="section-actions">
          <button
            type="button"
            className="icon-btn"
            title="New Unnamed Layer"
            onClick={() => boardActions.addLayer(activePanel.id)}
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Insert Image onto Panel (Ctrl+Shift+I)"
            onClick={async () => {
              try {
                const meta = await pickImageForCanvas();
                if (meta) {
                  boardActions.insertImageStroke(meta);
                  boardActions.notify(`Inserted ${meta.name ?? "image"}`);
                }
              } catch (err) {
                boardActions.notify(
                  err instanceof Error ? err.message : "Failed to insert image."
                );
              }
            }}
          >
            <ImagePlus size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Duplicate Layer"
            disabled={!activeLayer}
            onClick={() =>
              activeLayer &&
              boardActions.duplicateLayer(activePanel.id, activeLayer.id)
            }
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Clear Active Layer"
            disabled={!activeLayer || activeLayer.strokes.length === 0}
            onClick={() =>
              activeLayer &&
              boardActions.clearLayer(activePanel.id, activeLayer.id)
            }
          >
            <Eraser size={13} />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            title="Delete Layer"
            disabled={!activeLayer || activePanel.layers.length <= 1}
            onClick={() =>
              activeLayer &&
              boardActions.deleteLayer(activePanel.id, activeLayer.id)
            }
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {activeLayer && (
        <div className="layer-opacity-bar">
          <span className="field-label">Opacity</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(activeLayer.opacity * 100)}
            onChange={(e) =>
              boardActions.updateLayer(activePanel.id, activeLayer.id, {
                opacity: Number(e.target.value) / 100,
              })
            }
          />
          <span className="field-val">
            {Math.round(activeLayer.opacity * 100)}%
          </span>
        </div>
      )}

      <div className="layer-list">
        {displayLayers.map((layer, visualIdx) => {
          const isSelected = layer.id === activeLayerId;
          const isTop = visualIdx === 0;
          const isBottom = visualIdx === displayLayers.length - 1;

          return (
            <div
              key={layer.id}
              className={`layer-row ${isSelected ? "is-selected" : ""} ${!layer.visible ? "is-hidden" : ""}`}
              onClick={() => boardActions.selectLayer(layer.id)}
              onContextMenu={(e) =>
                openLayerMenu(
                  e,
                  layer.id,
                  layer.name,
                  isTop,
                  isBottom,
                  layer.strokes.length
                )
              }
            >
              <button
                type="button"
                className="layer-toggle"
                title={layer.visible ? "Hide Layer" : "Show Layer"}
                onClick={(e) => {
                  e.stopPropagation();
                  boardActions.updateLayer(activePanel.id, layer.id, {
                    visible: !layer.visible,
                  });
                }}
              >
                {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>

              <button
                type="button"
                className={`layer-toggle ${layer.locked ? "is-locked" : ""}`}
                title={layer.locked ? "Unlock Layer" : "Lock Layer"}
                onClick={(e) => {
                  e.stopPropagation();
                  boardActions.updateLayer(activePanel.id, layer.id, {
                    locked: !layer.locked,
                  });
                }}
              >
                {layer.locked ? <Lock size={12} /> : <Unlock size={12} />}
              </button>

              <div
                className="layer-name-wrap"
                title="Double-click to name · Right-click for layer options"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingLayerId(layer.id);
                  setDraftName(layer.name);
                }}
              >
                {editingLayerId === layer.id ? (
                  <input
                    className="layer-rename-input"
                    value={draftName}
                    placeholder="Layer name..."
                    autoFocus
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename();
                      if (e.key === "Escape") setEditingLayerId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : layer.name ? (
                  <span className="layer-name">{layer.name}</span>
                ) : (
                  <span className="layer-name is-unnamed">Unnamed</span>
                )}
                <span className="layer-strokes">{layer.strokes.length}</span>
              </div>

              <div className="layer-order-btns">
                <button
                  type="button"
                  className="layer-order-btn"
                  title="Move Layer Up"
                  disabled={isTop}
                  onClick={(e) => {
                    e.stopPropagation();
                    boardActions.moveLayer(activePanel.id, layer.id, "up");
                  }}
                >
                  <ArrowUp size={11} />
                </button>
                <button
                  type="button"
                  className="layer-order-btn"
                  title="Move Layer Down"
                  disabled={isBottom}
                  onClick={(e) => {
                    e.stopPropagation();
                    boardActions.moveLayer(activePanel.id, layer.id, "down");
                  }}
                >
                  <ArrowDown size={11} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <span className="inspector-tip">
        Double-click to name · Right-click for Merge Down & more.
      </span>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          entries={ctxMenu.entries}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
}
