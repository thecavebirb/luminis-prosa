import { ArrowUpRight, MessageSquareQuote, X } from "lucide-react";
import { InlineRun, ScreenplayDoc } from "../types/luminis";

interface CharacterIsolationModalProps {
  characterName: string | null;
  doc: ScreenplayDoc | null;
  onClose: () => void;
  onJumpToBlock: (blockId: string) => void;
}

function runsPlain(runs: InlineRun[]): string {
  return runs
    .filter((r): r is Extract<InlineRun, { kind: "text" }> => r.kind === "text")
    .map((r) => r.text)
    .join("");
}

export function CharacterIsolationModal({
  characterName,
  doc,
  onClose,
  onJumpToBlock,
}: CharacterIsolationModalProps) {
  if (!characterName || !doc) return null;

  const target = characterName.trim().toUpperCase();
  const entries: Array<{
    scene: string;
    blockId: string;
    extension?: string | null;
    lines: Array<{ kind: "parenthetical" | "dialogue"; text: string }>;
  }> = [];

  let currentScene = "OPENING";
  let i = 0;
  while (i < doc.blocks.length) {
    const b = doc.blocks[i];
    if (b.type === "scene_heading") {
      currentScene = runsPlain(b.runs).trim().toUpperCase() || "SCENE";
      i += 1;
      continue;
    }
    if (b.type === "character" && b.name.trim().toUpperCase() === target) {
      const lines: Array<{ kind: "parenthetical" | "dialogue"; text: string }> = [];
      let j = i + 1;
      while (j < doc.blocks.length) {
        const nb = doc.blocks[j];
        if (nb.type === "parenthetical") {
          lines.push({ kind: "parenthetical", text: runsPlain(nb.runs) });
          j += 1;
        } else if (nb.type === "dialogue") {
          lines.push({ kind: "dialogue", text: runsPlain(nb.runs) });
          j += 1;
        } else {
          break;
        }
      }
      entries.push({
        scene: currentScene,
        blockId: b.id,
        extension: b.extension,
        lines,
      });
      i = j;
      continue;
    }
    i += 1;
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card redline-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Dialogue Pass: ${target}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(680px, 92vw)",
          maxWidth: 680,
          maxHeight: "82vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MessageSquareQuote size={16} />
            <div>
              <div style={{ fontWeight: 650, fontSize: 13.5 }}>
                Dialogue Pass: {target}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                {entries.length} {entries.length === 1 ? "speech" : "speeches"} in sequence ·
                read aloud to check voice consistency
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} title="Close" aria-label="Close dialogue pass">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="redline-body">
          {entries.length === 0 ? (
            <div className="redline-empty">No dialogue blocks found for {target}.</div>
          ) : (
            entries.map((e, idx) => (
              <div key={`${e.blockId}-${idx}`} className="redline-para changed">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 6,
                    fontSize: 11,
                    color: "var(--text-muted)",
                    fontWeight: 600,
                  }}
                >
                  <span>
                    {e.scene}
                    {e.extension ? ` (${e.extension})` : ""}
                  </span>
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 6px" }}
                    onClick={() => {
                      onJumpToBlock(e.blockId);
                      onClose();
                    }}
                    title="Jump to this speech in Page View"
                  >
                    <ArrowUpRight size={12} />
                    <span>Jump</span>
                  </button>
                </div>
                {e.lines.map((l, lIdx) => (
                  <div
                    key={lIdx}
                    style={{
                      fontFamily: "var(--font-script, 'Courier Prime', monospace)",
                      fontSize: 13,
                      color: l.kind === "parenthetical" ? "var(--text-muted)" : "var(--text-primary)",
                      fontStyle: l.kind === "parenthetical" ? "italic" : "normal",
                      marginBottom: 3,
                    }}
                  >
                    {l.text}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
