import { useState } from "react";
import { GitCompare, RotateCcw, X } from "lucide-react";
import { RedlineDiff, SnapshotInfo } from "../types/luminis";

interface RedlineModalProps {
  open: boolean;
  snapshot: SnapshotInfo | null;
  diff: RedlineDiff | null;
  loading: boolean;
  onClose: () => void;
  onRestore: (snapshotId: string) => void;
}

export function RedlineModal({
  open,
  snapshot,
  diff,
  loading,
  onClose,
  onRestore,
}: RedlineModalProps) {
  const [changesOnly, setChangesOnly] = useState(true);

  if (!open || !snapshot) return null;

  const visibleParagraphs = diff
    ? changesOnly
      ? diff.paragraphs.filter((p) => p.changed)
      : diff.paragraphs
    : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card redline-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Snapshot Redline: ${snapshot.label || "Auto Snapshot"}`}
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(780px, 92vw)", maxHeight: "84vh", display: "flex", flexDirection: "column" }}
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <GitCompare size={16} />
            <div>
              <div style={{ fontWeight: 650, fontSize: 13.5 }}>
                Snapshot Redline: {snapshot.label || "Auto Snapshot"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Saved {new Date(snapshot.created_at).toLocaleString()} compared to current draft
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} title="Close" aria-label="Close snapshot redline">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {diff && (
          <div className="redline-summary">
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12 }}>
              <span className="redline-badge-add">+{diff.words_added} words added</span>
              <span className="redline-badge-del">-{diff.words_removed} words removed</span>
              <span style={{ color: "var(--text-muted)" }}>
                {diff.changed_paragraphs} of {diff.total_paragraphs} blocks changed
              </span>
            </div>
            <div className="segmented">
              <button
                className={changesOnly ? "active" : ""}
                onClick={() => setChangesOnly(true)}
              >
                Changes Only
              </button>
              <button
                className={!changesOnly ? "active" : ""}
                onClick={() => setChangesOnly(false)}
              >
                Full Draft
              </button>
            </div>
          </div>
        )}

        <div className="redline-body">
          {loading ? (
            <div className="redline-empty">Computing redline diff...</div>
          ) : !diff ? (
            <div className="redline-empty">Unable to load diff for this snapshot.</div>
          ) : diff.changed_paragraphs === 0 ? (
            <div className="redline-empty">
              No differences between this snapshot and your current draft.
            </div>
          ) : (
            visibleParagraphs.map((para, idx) => (
              <div
                key={idx}
                className={`redline-para ${para.changed ? "changed" : "unchanged"}`}
              >
                {para.segments.map((seg, sIdx) => {
                  if (seg.kind === "insert") {
                    return (
                      <ins key={sIdx} className="redline-ins">
                        {seg.text}
                      </ins>
                    );
                  }
                  if (seg.kind === "delete") {
                    return (
                      <del key={sIdx} className="redline-del">
                        {seg.text}
                      </del>
                    );
                  }
                  return <span key={sIdx}>{seg.text}</span>;
                })}
              </div>
            ))
          )}
        </div>

        <div
          className="modal-footer"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: 12,
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            Red strikethrough = removed since snapshot · Green underline = added since snapshot
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="tool-btn" onClick={onClose}>
              Close
            </button>
            <button
              className="primary-btn"
              onClick={() => {
                onRestore(snapshot.id);
                onClose();
              }}
            >
              <RotateCcw size={13} />
              <span>Restore This Snapshot</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
