import { useMemo, useState } from "react";
import { ArrowUpRight, BookMarked, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  CodexCategory,
  CodexEntry,
  DocumentKind,
  InlineRun,
  NovelDoc,
  PanelScriptDoc,
  ScreenplayDoc,
} from "../types/luminis";

interface CodexPanelProps {
  kind: DocumentKind;
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc;
  entries: CodexEntry[];
  onAddEntry: (entry: Omit<CodexEntry, "id">) => void;
  onUpdateEntry: (entry: CodexEntry) => void;
  onDeleteEntry: (id: string) => void;
  onJumpToBlock: (blockId: string) => void;
}

const CATEGORIES: Array<{ id: CodexCategory; label: string }> = [
  { id: "character", label: "Character" },
  { id: "location", label: "Location" },
  { id: "object", label: "Object" },
  { id: "lore", label: "Lore" },
  { id: "subplot", label: "Subplot" },
];

function runsPlain(runs: InlineRun[]): string {
  return runs
    .filter((r): r is Extract<InlineRun, { kind: "text" }> => r.kind === "text")
    .map((r) => r.text)
    .join("");
}

interface SearchableUnit {
  blockId: string;
  label: string;
  textLower: string;
}

function buildSearchableUnits(
  kind: DocumentKind,
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc
): SearchableUnit[] {
  const units: SearchableUnit[] = [];
  if (kind === "panel") {
    const pn = doc as PanelScriptDoc;
    pn.containers.forEach((c, idx) => {
      const text = c.panels
        .map((p) => `${p.visual} ${p.lines.map((l) => `${l.character || ""} ${l.text}`).join(" ")}`)
        .join(" ")
        .toLowerCase();
      units.push({
        blockId: c.id,
        label: pn.format === "webtoon" ? c.title || `Episode ${idx + 1}` : `Page ${idx + 1}`,
        textLower: text,
      });
    });
    return units;
  }
  if (kind === "screenplay") {
    const sp = doc as ScreenplayDoc;
    let curId = "";
    let curLabel = "Opening";
    let curText: string[] = [];

    const flush = () => {
      if (curId && curText.length > 0) {
        units.push({
          blockId: curId,
          label: curLabel,
          textLower: curText.join(" ").toLowerCase(),
        });
      }
    };

    for (const b of sp.blocks) {
      if (b.type === "scene_heading") {
        flush();
        curId = b.id;
        curLabel = runsPlain(b.runs).trim().toUpperCase() || "SCENE";
        curText = [curLabel];
      } else if (b.type === "character") {
        if (!curId) curId = b.id;
        curText.push(b.name);
      } else if ("runs" in b) {
        if (!curId) curId = b.id;
        curText.push(runsPlain(b.runs));
      }
    }
    flush();
  } else {
    const nv = doc as NovelDoc;
    let curId = "";
    let curLabel = "Opening";
    let curText: string[] = [];

    const flush = () => {
      if (curId && curText.length > 0) {
        units.push({
          blockId: curId,
          label: curLabel,
          textLower: curText.join(" ").toLowerCase(),
        });
      }
    };

    for (const b of nv.blocks) {
      if (b.type === "chapter_heading" || b.type === "scene_heading") {
        flush();
        curId = b.id;
        curLabel = b.text.trim() || "Section";
        curText = [curLabel];
      } else if (b.type === "paragraph" || b.type === "block_quote") {
        if (!curId) curId = b.id;
        curText.push(runsPlain(b.runs));
      }
    }
    flush();
  }
  return units;
}

export function CodexPanel({
  kind,
  doc,
  entries,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onJumpToBlock,
}: CodexPanelProps) {
  const [filter, setFilter] = useState<CodexCategory | "all">("all");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<CodexCategory>("character");
  const [aliasesStr, setAliasesStr] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");

  const units = useMemo(() => buildSearchableUnits(kind, doc), [kind, doc]);

  const backlinksById = useMemo(() => {
    const map = new Map<string, Array<{ blockId: string; label: string }>>();
    for (const entry of entries) {
      const terms = [entry.name, ...entry.aliases]
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 2);
      if (terms.length === 0) {
        map.set(entry.id, []);
        continue;
      }
      const hits: Array<{ blockId: string; label: string }> = [];
      for (const u of units) {
        if (terms.some((term) => u.textLower.includes(term))) {
          hits.push({ blockId: u.blockId, label: u.label });
        }
      }
      map.set(entry.id, hits);
    }
    return map;
  }, [entries, units]);

  const resetForm = () => {
    setName("");
    setCategory("character");
    setAliasesStr("");
    setSummary("");
    setNotes("");
    setCreating(false);
    setEditingId(null);
  };

  const startEdit = (e: CodexEntry) => {
    setEditingId(e.id);
    setCreating(false);
    setName(e.name);
    setCategory(e.category);
    setAliasesStr(e.aliases.join(", "));
    setSummary(e.summary);
    setNotes(e.notes);
  };

  const saveForm = () => {
    if (!name.trim()) return;
    const aliases = aliasesStr
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (editingId) {
      onUpdateEntry({
        id: editingId,
        category,
        name: name.trim(),
        aliases,
        summary: summary.trim(),
        notes: notes.trim(),
      });
    } else {
      onAddEntry({
        category,
        name: name.trim(),
        aliases,
        summary: summary.trim(),
        notes: notes.trim(),
      });
    }
    resetForm();
  };

  const filtered = filter === "all" ? entries : entries.filter((e) => e.category === filter);

  return (
    <div className="form-stack">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <select
          className="field-input"
          style={{ height: 28, padding: "0 8px", fontSize: 12 }}
          value={filter}
          onChange={(e) => setFilter(e.target.value as CodexCategory | "all")}
        >
          <option value="all">All Categories ({entries.length})</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button
          className="primary-btn"
          style={{ height: 28, padding: "0 10px" }}
          onClick={() => {
            resetForm();
            setCreating(true);
          }}
        >
          <Plus size={13} />
          <span>Add</span>
        </button>
      </div>

      {(creating || editingId) && (
        <div className="note-card" style={{ cursor: "default", display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="field-input"
              placeholder="Name (e.g. Mara Vance)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            <select
              className="field-input"
              style={{ width: 108, flexShrink: 0 }}
              value={category}
              onChange={(e) => setCategory(e.target.value as CodexCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <input
            className="field-input"
            placeholder="Aliases (comma-separated, e.g. Mara, The Keeper)"
            value={aliasesStr}
            onChange={(e) => setAliasesStr(e.target.value)}
          />
          <input
            className="field-input"
            placeholder="One-line summary..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <textarea
            className="field-textarea"
            style={{ minHeight: 56 }}
            placeholder="Continuity facts, arc notes, appearance..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
            <button className="icon-btn" onClick={resetForm} title="Cancel" aria-label="Cancel">
              <X size={13} />
            </button>
            <button className="primary-btn" style={{ height: 26, padding: "0 10px" }} onClick={saveForm}>
              <Check size={13} />
              <span>{editingId ? "Update" : "Save"}</span>
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 && !creating ? (
        <div style={{ fontSize: 12, color: "var(--text-muted)", paddingTop: 6 }}>
          <BookMarked size={14} style={{ verticalAlign: "-2px", marginRight: 5 }} />
          No Codex entries yet. Add characters, locations, or props—Luminis Prosa links every scene
          where they appear and saves them in your <code>.luminis.json</code> sidecar.
        </div>
      ) : (
        filtered.map((entry) => {
          const hits = backlinksById.get(entry.id) ?? [];
          return (
            <div key={entry.id} className="note-card" style={{ cursor: "default" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <span className="codex-cat-pill">{entry.category}</span>
                  <strong style={{ fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {entry.name}
                  </strong>
                </div>
                <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 5px" }}
                    onClick={() => startEdit(entry)}
                    title="Edit Codex entry" aria-label="Edit Codex entry"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 5px", color: "var(--danger)" }}
                    onClick={() => onDeleteEntry(entry.id)}
                    title="Delete Codex entry" aria-label="Delete Codex entry"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              {entry.aliases.length > 0 && (
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                  aka {entry.aliases.join(", ")}
                </div>
              )}
              {entry.summary && (
                <div style={{ fontSize: 12, marginTop: 4 }}>{entry.summary}</div>
              )}
              {entry.notes && (
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 3, whiteSpace: "pre-wrap" }}>
                  {entry.notes}
                </div>
              )}

              <div className="codex-backlinks">
                <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 600 }}>
                  Appears in {hits.length} {hits.length === 1 ? "section" : "sections"}:
                </span>
                {hits.slice(0, 8).map((h, i) => (
                  <button
                    key={`${h.blockId}-${i}`}
                    className="codex-link-chip"
                    onClick={() => onJumpToBlock(h.blockId)}
                    title={`Jump to ${h.label}`}
                  >
                    <span>{h.label.slice(0, 26)}</span>
                    <ArrowUpRight size={10} />
                  </button>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
