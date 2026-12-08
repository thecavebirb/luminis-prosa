import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

export type ContextMenuEntry =
  | {
      type?: "item";
      label: string;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      onSelect: () => void;
    }
  | {
      type: "separator";
    }
  | {
      type: "label";
      text: string;
    };

interface ContextMenuProps {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
  headerContent?: ReactNode;
  onClose: () => void;
}

export function ContextMenu({
  x,
  y,
  entries,
  headerContent,
  onClose,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(
      pad,
      Math.min(x, window.innerWidth - rect.width - pad)
    );
    const top = Math.max(
      pad,
      Math.min(y, window.innerHeight - rect.height - pad)
    );
    setPos({ left, top });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="ctx-menu"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {headerContent && <div className="ctx-header">{headerContent}</div>}
      {entries.map((entry, idx) => {
        if (entry.type === "separator") {
          return <div key={`sep-${idx}`} className="ctx-sep" />;
        }
        if (entry.type === "label") {
          return (
            <div key={`lbl-${idx}`} className="ctx-label">
              {entry.text}
            </div>
          );
        }
        return (
          <button
            key={`${entry.label}-${idx}`}
            type="button"
            className={`ctx-item ${entry.danger ? "is-danger" : ""}`}
            disabled={entry.disabled}
            onClick={() => {
              entry.onSelect();
              onClose();
            }}
          >
            <span className="ctx-item-left">
              {entry.checked !== undefined && (
                <span className="ctx-check">{entry.checked ? "✓" : ""}</span>
              )}
              <span>{entry.label}</span>
            </span>
            {entry.shortcut && <kbd>{entry.shortcut}</kbd>}
          </button>
        );
      })}
    </div>
  );
}
