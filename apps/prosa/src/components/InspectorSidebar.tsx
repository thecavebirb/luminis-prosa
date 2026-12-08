import { useState } from "react";
import {
  Archive,
  ArrowLeftToLine,
  Check,
  Copy,
  GitCompare,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from "lucide-react";
import {
  CodexEntry,
  DocumentKind,
  InspectorTab,
  NovelDoc,
  NovelMetadata,
  NovelReports,
  PanelScriptDoc,
  ScreenplayDoc,
  ScreenplayReports,
  SnapshotInfo,
  TitlePageEntry,
} from "../types/luminis";
import { CodexPanel } from "./CodexPanel";

interface InspectorSidebarProps {
  kind: DocumentKind;
  tab: InspectorTab;
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc;
  hasDiskPath: boolean;
  screenplayReports: ScreenplayReports | null;
  novelReports: NovelReports | null;
  snapshots: SnapshotInfo[];
  selectedNoteKey: string | null;
  onTabChange: (t: InspectorTab) => void;
  onUpdateScreenplayTitlePage: (entries: TitlePageEntry[]) => void;
  onUpdateNovelMetadata: (meta: NovelMetadata) => void;
  onUpdatePanelDoc?: (next: PanelScriptDoc) => void;
  onJumpToBlock: (blockId: string) => void;
  onInsertNote: (text: string) => void;
  onUpdateNote: (blockId: string, oldText: string, newText: string) => void;
  onDeleteNote: (blockId: string, text: string) => void;
  onCutSelectionToBoneyard: () => void;
  onAddBoneyardItem: (text: string) => void;
  onUpdateBoneyardItem: (blockId: string, text: string) => void;
  onDeleteBoneyardItem: (blockId: string) => void;
  onInsertBoneyardToEditor: (text: string) => void;
  codexEntries: CodexEntry[];
  onAddCodexEntry: (entry: Omit<CodexEntry, "id">) => void;
  onUpdateCodexEntry: (entry: CodexEntry) => void;
  onDeleteCodexEntry: (id: string) => void;
  onIsolateCharacter: (characterName: string) => void;
  onCreateSnapshot: () => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onCompareSnapshot: (snapshot: SnapshotInfo) => void;
}

export function InspectorSidebar({
  kind,
  tab,
  doc,
  hasDiskPath,
  screenplayReports,
  novelReports,
  snapshots,
  selectedNoteKey,
  onTabChange,
  onUpdateScreenplayTitlePage,
  onUpdateNovelMetadata,
  onUpdatePanelDoc,
  onJumpToBlock,
  onInsertNote,
  onUpdateNote,
  onDeleteNote,
  onCutSelectionToBoneyard,
  onAddBoneyardItem,
  onUpdateBoneyardItem,
  onDeleteBoneyardItem,
  onInsertBoneyardToEditor,
  codexEntries,
  onAddCodexEntry,
  onUpdateCodexEntry,
  onDeleteCodexEntry,
  onIsolateCharacter,
  onCreateSnapshot,
  onRestoreSnapshot,
  onCompareSnapshot,
}: InspectorSidebarProps) {
  const [draftNote, setDraftNote] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [draftCut, setDraftCut] = useState("");
  const [editingCutId, setEditingCutId] = useState<string | null>(null);
  const [editingCutText, setEditingCutText] = useState("");

  const spDoc = kind === "screenplay" ? (doc as ScreenplayDoc) : null;
  const nvDoc = kind === "novel" ? (doc as NovelDoc) : null;
  const pnDoc = kind === "panel" ? (doc as PanelScriptDoc) : null;

  const getTitleField = (keyName: string): string => {
    if (!spDoc) return "";
    const found = spDoc.title_page.find(
      (e) => e.key.toLowerCase() === keyName.toLowerCase()
    );
    return found ? found.values.join("\n") : "";
  };

  const setTitleField = (keyName: string, val: string) => {
    if (!spDoc) return;
    const next = spDoc.title_page.map((e) => ({ ...e, values: [...e.values] }));
    const idx = next.findIndex((e) => e.key.toLowerCase() === keyName.toLowerCase());
    const values = val
      .split("\n")
      .map((s) => s.trimEnd())
      .filter((s, _i, arr) => s.length > 0 || arr.length === 1);
    if (idx >= 0) {
      if (val.trim() === "") next.splice(idx, 1);
      else next[idx].values = values;
    } else if (val.trim() !== "") {
      next.push({ key: keyName, values });
    }
    onUpdateScreenplayTitlePage(next);
  };

  const notes =
    kind === "screenplay"
      ? screenplayReports?.notes ?? []
      : novelReports?.notes ?? [];

  const boneyardItems: Array<{ id: string; text: string }> =
    kind === "screenplay" && spDoc
      ? spDoc.blocks
          .filter((b): b is Extract<ScreenplayDoc["blocks"][number], { type: "boneyard" }> => b.type === "boneyard")
          .map((b) => ({ id: b.id, text: b.text }))
      : nvDoc
      ? nvDoc.blocks
          .filter((b): b is Extract<NovelDoc["blocks"][number], { type: "boneyard" }> => b.type === "boneyard")
          .map((b) => ({ id: b.id, text: b.text }))
      : [];

  return (
    <aside className="sidebar-right">
      <div
        className="inspector-tabs"
        style={
          {
            "--tab-idx":
              tab === "notes"
                ? 0
                : tab === "boneyard"
                ? 1
                : tab === "codex"
                ? 2
                : 3,
          } as React.CSSProperties
        }
      >
        <span className="inspector-tab-indicator" aria-hidden="true" />
        <button
          className={tab === "notes" ? "active" : ""}
          onClick={() => onTabChange("notes")}
        >
          Notes ({notes.length})
        </button>
        <button
          className={tab === "boneyard" ? "active" : ""}
          onClick={() => onTabChange("boneyard")}
          title="Boneyard / Cuttings Drawer"
        >
          Cuts ({boneyardItems.length})
        </button>
        <button
          className={tab === "codex" ? "active" : ""}
          onClick={() => onTabChange("codex")}
          title="Story Bible / Codex"
        >
          Codex ({codexEntries.length})
        </button>
        <button
          className={tab === "snapshots" ? "active" : ""}
          onClick={() => onTabChange("snapshots")}
        >
          History
        </button>
      </div>

      <div className="sidebar-scroll">
        {tab === "meta" && kind === "screenplay" && spDoc && (
          <div className="form-stack">
            <label className="field-label">
              Title
              <input
                className="field-input"
                value={getTitleField("Title")}
                onChange={(e) => setTitleField("Title", e.target.value)}
              />
            </label>
            <label className="field-label">
              Credit
              <input
                className="field-input"
                value={getTitleField("Credit")}
                placeholder="Written by"
                onChange={(e) => setTitleField("Credit", e.target.value)}
              />
            </label>
            <label className="field-label">
              Author(s)
              <input
                className="field-input"
                value={getTitleField("Author")}
                onChange={(e) => setTitleField("Author", e.target.value)}
              />
            </label>
            <label className="field-label">
              Source
              <input
                className="field-input"
                value={getTitleField("Source")}
                placeholder="Based on..."
                onChange={(e) => setTitleField("Source", e.target.value)}
              />
            </label>
            <label className="field-label">
              Draft Date
              <input
                className="field-input"
                value={getTitleField("Draft date")}
                onChange={(e) => setTitleField("Draft date", e.target.value)}
              />
            </label>
            <label className="field-label">
              Contact
              <textarea
                className="field-textarea"
                value={getTitleField("Contact")}
                onChange={(e) => setTitleField("Contact", e.target.value)}
              />
            </label>
          </div>
        )}

        {tab === "meta" && kind === "novel" && nvDoc && (
          <div className="form-stack">
            <label className="field-label">
              Book Title
              <input
                className="field-input"
                value={nvDoc.metadata.title}
                onChange={(e) =>
                  onUpdateNovelMetadata({ ...nvDoc.metadata, title: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Subtitle
              <input
                className="field-input"
                value={nvDoc.metadata.subtitle}
                onChange={(e) =>
                  onUpdateNovelMetadata({ ...nvDoc.metadata, subtitle: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Author
              <input
                className="field-input"
                value={nvDoc.metadata.author}
                onChange={(e) =>
                  onUpdateNovelMetadata({ ...nvDoc.metadata, author: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Running Header Surname (Shunn)
              <input
                className="field-input"
                value={nvDoc.metadata.surname}
                placeholder="SURNAME"
                onChange={(e) =>
                  onUpdateNovelMetadata({ ...nvDoc.metadata, surname: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Target Word Count
              <input
                className="field-input"
                type="number"
                min={0}
                value={nvDoc.metadata.target_words ?? ""}
                onChange={(e) =>
                  onUpdateNovelMetadata({
                    ...nvDoc.metadata,
                    target_words: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </label>
          </div>
        )}

        {tab === "meta" && kind === "panel" && pnDoc && (
          <div className="form-stack">
            <label className="field-label">
              {pnDoc.format === "webtoon" ? "Series Title" : "Comic Title"}
              <input
                className="field-input"
                value={pnDoc.title}
                onChange={(e) =>
                  onUpdatePanelDoc?.({ ...pnDoc, title: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              {pnDoc.format === "webtoon" ? "Episode #" : "Issue #"}
              <input
                className="field-input"
                value={pnDoc.issue_or_episode}
                onChange={(e) =>
                  onUpdatePanelDoc?.({ ...pnDoc, issue_or_episode: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Writer
              <input
                className="field-input"
                value={pnDoc.author}
                onChange={(e) =>
                  onUpdatePanelDoc?.({ ...pnDoc, author: e.target.value })
                }
              />
            </label>
            <label className="field-label">
              Format
              <select
                className="field-input"
                value={pnDoc.format}
                onChange={(e) =>
                  onUpdatePanelDoc?.({
                    ...pnDoc,
                    format: e.target.value as PanelScriptDoc["format"],
                  })
                }
              >
                <option value="comic">Print Comic · Full Script</option>
                <option value="webtoon">Webtoon · Vertical Scroll</option>
              </select>
            </label>
          </div>
        )}

        {tab === "notes" && (
          <div className="form-stack">
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="field-input"
                placeholder="Insert note at cursor..."
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && draftNote.trim()) {
                    onInsertNote(draftNote);
                    setDraftNote("");
                  }
                }}
              />
              <button
                className="primary-btn"
                onClick={() => {
                  if (draftNote.trim()) {
                    onInsertNote(draftNote);
                    setDraftNote("");
                  }
                }}
                title="Insert Inline Note"
              >
                <Plus size={14} />
              </button>
            </div>
            {notes.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)", paddingTop: 8 }}>
                No notes yet. Add inline notes with <code>[[note]]</code> in Fountain or
                using the field above.
              </div>
            ) : (
              notes.map((n, idx) => {
                const nKey = `${n.block_id}::${n.text}`;
                const isSelected = selectedNoteKey === nKey;
                const isEditing = editingKey === `${nKey}::${idx}`;
                return (
                  <div
                    key={`${n.block_id}-${idx}`}
                    className={`note-card ${isSelected ? "active" : ""}`}
                    onClick={() => onJumpToBlock(n.block_id)}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <div className="note-card-ctx" style={{ marginBottom: 0 }}>
                        {n.context}
                      </div>
                      <div
                        style={{ display: "flex", gap: 2, flexShrink: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px" }}
                          title="Edit Note" aria-label="Edit Note"
                          onClick={() => {
                            setEditingKey(`${nKey}::${idx}`);
                            setEditingText(n.text);
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px", color: "var(--danger)" }}
                          title="Delete Note" aria-label="Delete Note"
                          onClick={() => onDeleteNote(n.block_id, n.text)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div
                        style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 6 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <textarea
                          className="field-textarea"
                          style={{ minHeight: 54 }}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          autoFocus
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
                          <button
                            className="icon-btn"
                            onClick={() => setEditingKey(null)}
                            title="Cancel" aria-label="Cancel"
                          >
                            <X size={13} />
                          </button>
                          <button
                            className="primary-btn"
                            style={{ height: 26, padding: "0 9px" }}
                            onClick={() => {
                              onUpdateNote(n.block_id, n.text, editingText);
                              setEditingKey(null);
                            }}
                          >
                            <Check size={13} />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ fontSize: 12.5, marginTop: 4 }}>{n.text}</div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "boneyard" && (
          <div className="form-stack">
            <button
              className="primary-btn"
              onClick={onCutSelectionToBoneyard}
              title="Cut selected text from the editor into the Boneyard (Ctrl+Shift+X)"
            >
              <Scissors size={14} />
              <span>Cut Selection to Boneyard</span>
            </button>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <textarea
                className="field-textarea"
                style={{ minHeight: 62 }}
                placeholder="Stash a cut line, alternate take, or discarded beat..."
                value={draftCut}
                onChange={(e) => setDraftCut(e.target.value)}
              />
              <button
                className="tool-btn"
                style={{ alignSelf: "flex-end", border: "1px solid var(--border-subtle)" }}
                disabled={!draftCut.trim()}
                onClick={() => {
                  if (draftCut.trim()) {
                    onAddBoneyardItem(draftCut.trim());
                    setDraftCut("");
                  }
                }}
              >
                <Archive size={13} />
                <span>Stash Clipping</span>
              </button>
            </div>

            {boneyardItems.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)", paddingTop: 4 }}>
                Boneyard is empty. Cut scenes or alternate lines here—they stay saved in your
                plain-text file (<code>{kind === "screenplay" ? "/* ... */" : "<!-- boneyard -->"}</code>)
                and never print on export.
              </div>
            ) : (
              boneyardItems.map((item) => {
                const words = item.text.trim() ? item.text.trim().split(/\s+/).length : 0;
                const isEditing = editingCutId === item.id;
                return (
                  <div key={item.id} className="note-card boneyard-card">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 600 }}>
                        {words} {words === 1 ? "word" : "words"}
                      </span>
                      <div style={{ display: "flex", gap: 2 }}>
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px" }}
                          title="Insert at cursor" aria-label="Insert at cursor"
                          onClick={() => onInsertBoneyardToEditor(item.text)}
                        >
                          <ArrowLeftToLine size={12} />
                        </button>
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px" }}
                          title="Copy text" aria-label="Copy text"
                          onClick={() => navigator.clipboard?.writeText(item.text)}
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px" }}
                          title="Edit clipping" aria-label="Edit clipping"
                          onClick={() => {
                            setEditingCutId(item.id);
                            setEditingCutText(item.text);
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          className="icon-btn"
                          style={{ height: 22, padding: "0 5px", color: "var(--danger)" }}
                          title="Delete permanently" aria-label="Delete permanently"
                          onClick={() => onDeleteBoneyardItem(item.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <textarea
                          className="field-textarea"
                          style={{ minHeight: 72 }}
                          value={editingCutText}
                          onChange={(e) => setEditingCutText(e.target.value)}
                          autoFocus
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
                          <button
                            className="icon-btn"
                            onClick={() => setEditingCutId(null)}
                            title="Cancel" aria-label="Cancel"
                          >
                            <X size={13} />
                          </button>
                          <button
                            className="primary-btn"
                            style={{ height: 26, padding: "0 9px" }}
                            onClick={() => {
                              if (editingCutText.trim()) {
                                onUpdateBoneyardItem(item.id, editingCutText.trim());
                              }
                              setEditingCutId(null);
                            }}
                          >
                            <Check size={13} />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="boneyard-text">{item.text}</div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "codex" && (
          <CodexPanel
            kind={kind}
            doc={doc}
            entries={codexEntries}
            onAddEntry={onAddCodexEntry}
            onUpdateEntry={onUpdateCodexEntry}
            onDeleteEntry={onDeleteCodexEntry}
            onJumpToBlock={onJumpToBlock}
          />
        )}

        {tab === "reports" && kind === "screenplay" && screenplayReports && (
          <div className="form-stack">
            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              <strong>{screenplayReports.total_pages}</strong> pages ·{" "}
              <strong>{screenplayReports.scene_count}</strong> scenes ·{" "}
              <strong>{screenplayReports.total_words}</strong> words ·{" "}
              <strong>{screenplayReports.dialogue_ratio_pct}%</strong> dialogue
            </div>

            {screenplayReports.cards.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 650,
                    color: "var(--text-muted)",
                    marginBottom: 4,
                  }}
                >
                  SCENE PACING
                </div>
                <div className="pacing-strip" title="Relative word length per scene (click to jump)">
                  {(() => {
                    const maxW = Math.max(1, ...screenplayReports.cards.map((c) => c.word_count));
                    return screenplayReports.cards.map((c) => (
                      <button
                        key={c.block_id}
                        className="pacing-bar"
                        style={{ height: `${Math.max(16, Math.round((c.word_count / maxW) * 100))}%` }}
                        onClick={() => onJumpToBlock(c.block_id)}
                        title={`${c.heading} (${c.word_count} words)`}
                      />
                    ));
                  })()}
                </div>
              </div>
            )}

            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 650,
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                CHARACTERS (CLICK FOR DIALOGUE PASS)
              </div>
              <table className="stat-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Lines</th>
                    <th>Words</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {screenplayReports.characters.map((c) => (
                    <tr
                      key={c.name}
                      style={{ cursor: "pointer" }}
                      onClick={() => onIsolateCharacter(c.name)}
                      title={`Open Dialogue-Only Pass for ${c.name}`}
                    >
                      <td style={{ color: "var(--accent)", fontWeight: 550 }}>{c.name}</td>
                      <td>{c.dialogue_blocks}</td>
                      <td>{c.word_count}</td>
                      <td>{c.percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 650,
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                LOCATIONS
              </div>
              <table className="stat-table">
                <thead>
                  <tr>
                    <th>Location</th>
                    <th>Scenes</th>
                    <th>I/E</th>
                  </tr>
                </thead>
                <tbody>
                  {screenplayReports.locations.map((l) => (
                    <tr key={l.location}>
                      <td>{l.location}</td>
                      <td>{l.scene_count}</td>
                      <td>
                        {l.int_count}/{l.ext_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 650,
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                TIME OF DAY
              </div>
              <table className="stat-table">
                <tbody>
                  {screenplayReports.day_night.map((d) => (
                    <tr key={d.label}>
                      <td>{d.label}</td>
                      <td style={{ textAlign: "right" }}>{d.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 650,
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                PROSE ECHOES ({screenplayReports.echoes.length})
              </div>
              {screenplayReports.echoes.length === 0 ? (
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  No close word repetitions detected.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {screenplayReports.echoes.slice(0, 12).map((e, i) => (
                    <button
                      key={`${e.block_id}-${i}`}
                      className="echo-row"
                      onClick={() => onJumpToBlock(e.block_id)}
                    >
                      <strong>{e.word}</strong>
                      <span>{e.distance_words}w apart</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "reports" && kind === "novel" && novelReports && (
          <div className="form-stack">
            <div style={{ fontSize: 12.5 }}>
              <strong>{novelReports.total_words.toLocaleString()}</strong> words · ~
              <strong>{novelReports.est_reading_minutes}</strong> min read
            </div>
            {novelReports.target_words ? (
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 11.5,
                    marginBottom: 5,
                    color: "var(--text-secondary)",
                  }}
                >
                  <span>Manuscript Goal</span>
                  <span>
                    {novelReports.target_progress_pct ?? 0}% of{" "}
                    {novelReports.target_words.toLocaleString()}
                  </span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: "var(--bg-desk)",
                    overflow: "hidden",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, novelReports.target_progress_pct ?? 0)}%`,
                      height: "100%",
                      background: "var(--accent)",
                    }}
                  />
                </div>
              </div>
            ) : null}

            <table className="stat-table">
              <thead>
                <tr>
                  <th>Chapter / Scene</th>
                  <th style={{ textAlign: "right" }}>Words</th>
                </tr>
              </thead>
              <tbody>
                {novelReports.outline.map((item) => (
                  <tr
                    key={item.block_id}
                    style={{ cursor: "pointer" }}
                    onClick={() => onJumpToBlock(item.block_id)}
                  >
                    <td style={{ paddingLeft: item.kind === "scene" ? 14 : 4 }}>
                      {item.title}
                    </td>
                    <td style={{ textAlign: "right" }}>{item.word_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 650,
                  color: "var(--text-muted)",
                  marginBottom: 4,
                }}
              >
                PROSE ECHOES ({novelReports.echoes.length})
              </div>
              {novelReports.echoes.length === 0 ? (
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  No close word repetitions detected.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {novelReports.echoes.slice(0, 12).map((e, i) => (
                    <button
                      key={`${e.block_id}-${i}`}
                      className="echo-row"
                      onClick={() => onJumpToBlock(e.block_id)}
                    >
                      <strong>{e.word}</strong>
                      <span>{e.distance_words}w apart</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "snapshots" && (
          <div className="form-stack">
            <button className="primary-btn" onClick={onCreateSnapshot}>
              <History size={14} />
              <span>Create Snapshot Now</span>
            </button>
            {!hasDiskPath ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Save the document to disk first. Snapshots are stored silently in your OS
                app data directory so your script folder stays clean.
              </div>
            ) : snapshots.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                No snapshots recorded for this file yet.
              </div>
            ) : (
              snapshots.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-elevated)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 550 }}>
                      {s.label || "Auto Snapshot"}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {new Date(s.created_at).toLocaleString()} · {s.bytes} B
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                    <button
                      className="icon-btn"
                      onClick={() => onCompareSnapshot(s)}
                      title="Compare snapshot against current draft (Redline)" aria-label="Compare snapshot against current draft (Redline)"
                    >
                      <GitCompare size={13} />
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => onRestoreSnapshot(s.id)}
                      title="Restore this snapshot" aria-label="Restore this snapshot"
                    >
                      <RotateCcw size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
