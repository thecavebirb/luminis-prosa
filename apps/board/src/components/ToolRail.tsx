import { useEffect, useRef, useState } from "react";
import {
  Brush,
  Eraser,
  Hand,
  ImagePlus,
  Layers,
  MousePointer2,
  Pipette,
  Redo2,
  Shapes,
  Undo2,
  Video,
} from "lucide-react";
import { pickImageForCanvas } from "../project/imageImport";
import { boardActions, useBoardStore } from "../store/useBoardStore";
import type { CanvasTool } from "../types/board";
import { ColorWheel } from "./ColorWheel";
import { OnionSkinPopover } from "./OnionSkinPopover";

const TOOLS: {
  id: CanvasTool;
  label: string;
  shortcut: string;
  icon: typeof Brush;
}[] = [
  { id: "select", label: "Select & Move (Hold for temp)", shortcut: "V", icon: MousePointer2 },
  { id: "brush", label: "Vector Brush", shortcut: "B", icon: Brush },
  { id: "shape", label: "Shape Tools", shortcut: "U", icon: Shapes },
  { id: "eraser", label: "Vector Eraser (Hold for temp)", shortcut: "E", icon: Eraser },
  { id: "eyedropper", label: "Eyedropper (or Alt in Brush)", shortcut: "I", icon: Pipette },
  { id: "camera", label: "Camera Frame & Keyframes", shortcut: "C", icon: Video },
  { id: "hand", label: "Pan Canvas (or Space+Drag)", shortcut: "H", icon: Hand },
];

export function ToolRail() {
  const activeTool = useBoardStore((s) => s.brush.tool);
  const brushColor = useBoardStore((s) => s.brush.color);
  const onionEnabled = useBoardStore((s) => s.onionSkin.enabled);
  const canUndo = useBoardStore((s) => s.past.length > 0);
  const canRedo = useBoardStore((s) => s.future.length > 0);

  const [onionPopoverPos, setOnionPopoverPos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [colorPopoverPos, setColorPopoverPos] = useState<{
    left: number;
    top: number;
  } | null>(null);

  const railRef = useRef<HTMLElement | null>(null);
  const onionBtnRef = useRef<HTMLButtonElement | null>(null);
  const colorBtnRef = useRef<HTMLButtonElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (railRef.current && !railRef.current.contains(e.target as Node)) {
        setOnionPopoverPos(null);
        setColorPopoverPos(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const computeSidePos = (el: HTMLElement | null, estimatedHeight: number) => {
    if (!el) return { left: 52, top: 120 };
    const rect = el.getBoundingClientRect();
    const top = Math.max(
      74,
      Math.min(rect.top, window.innerHeight - estimatedHeight - 12)
    );
    return { left: rect.right + 8, top };
  };

  const openOnionPopover = () => {
    setColorPopoverPos(null);
    setOnionPopoverPos(computeSidePos(onionBtnRef.current, 320));
  };

  const handleOnionPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    longPressTriggeredRef.current = false;
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      openOnionPopover();
    }, 320);
  };

  const handleOnionPointerUp = () => {
    clearHoldTimer();
  };

  const handleOnionClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    boardActions.toggleOnionSkin();
  };

  const handleInsertImage = async () => {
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
  };

  return (
    <aside ref={railRef} className="board-tool-rail" aria-label="Studio Tools">
      <div className="rail-group">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const isActive = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`rail-btn ${isActive ? "is-active" : ""}`}
              title={`${t.label} (${t.shortcut})`}
              onClick={() => boardActions.setTool(t.id)}
            >
              <Icon size={15} />
            </button>
          );
        })}
        <button
          type="button"
          className="rail-btn"
          title="Insert Image (Ctrl+Shift+I · or drag & drop image onto canvas)"
          onClick={handleInsertImage}
        >
          <ImagePlus size={15} />
        </button>
      </div>

      <div className="rail-divider" />

      <div className="rail-popover-anchor">
        <button
          ref={colorBtnRef}
          type="button"
          className="rail-color-swatch"
          style={{ backgroundColor: brushColor }}
          title="Brush Color Wheel"
          onClick={() => {
            setOnionPopoverPos(null);
            setColorPopoverPos((prev) =>
              prev ? null : computeSidePos(colorBtnRef.current, 340)
            );
          }}
        />
        {colorPopoverPos && (
          <div
            className="floating-popover color-popover rail-fixed-popover"
            style={{ left: colorPopoverPos.left, top: colorPopoverPos.top }}
          >
            <ColorWheel
              color={brushColor}
              onChange={(hex) => boardActions.setBrushColor(hex)}
            />
          </div>
        )}
      </div>

      <div className="rail-divider" />

      <div className="rail-group">
        <div className="rail-popover-anchor">
          <button
            ref={onionBtnRef}
            type="button"
            className={`rail-btn has-hold ${onionEnabled ? "is-active" : ""}`}
            title="Onion Skin (O) · Hold or Right-click for settings"
            onPointerDown={handleOnionPointerDown}
            onPointerUp={handleOnionPointerUp}
            onPointerLeave={handleOnionPointerUp}
            onClick={handleOnionClick}
            onContextMenu={(e) => {
              e.preventDefault();
              clearHoldTimer();
              setOnionPopoverPos((prev) =>
                prev ? null : computeSidePos(onionBtnRef.current, 320)
              );
            }}
          >
            <Layers size={15} />
            <span className="hold-corner-dot" />
          </button>

          {onionPopoverPos && (
            <div
              className="rail-fixed-popover"
              style={{ left: onionPopoverPos.left, top: onionPopoverPos.top }}
            >
              <OnionSkinPopover onClose={() => setOnionPopoverPos(null)} />
            </div>
          )}
        </div>
      </div>

      <div className="rail-divider" />

      <div className="rail-group">
        <button
          type="button"
          className="rail-btn"
          title="Undo (Ctrl+Z)"
          disabled={!canUndo}
          onClick={() => boardActions.undo()}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="rail-btn"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={() => boardActions.redo()}
        >
          <Redo2 size={14} />
        </button>
      </div>
    </aside>
  );
}
