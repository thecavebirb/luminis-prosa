import {
  ArrowDown,
  ArrowUp,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Volume2,
} from "lucide-react";
import {
  PanelContainer,
  PanelHeight,
  PanelItem,
  PanelLineKind,
  PanelScriptDoc,
} from "../types/luminis";
import { nextPanelId } from "../editor/panel/panelSerializer";

interface PanelEditorProps {
  doc: PanelScriptDoc;
  onDocChange: (next: PanelScriptDoc) => void;
}

const SHOTS = ["Wide", "Medium", "Close-Up", "Extreme Close-Up", "Establishing", "Full Bleed"];
const SCROLL_GAPS = ["SCROLL PAUSE", "BELOW-THE-FOLD REVEAL", "TIME TRANSITION"];

function wordCount(s: string): number {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function PanelEditor({ doc, onDocChange }: PanelEditorProps) {
  const isWebtoon = doc.format === "webtoon";
  const balloonWarn = isWebtoon ? 20 : 25;
  const balloonMax = isWebtoon ? 25 : 30;
  const panelMax = isWebtoon ? 45 : 55;

  const updateContainer = (cId: string, updater: (c: PanelContainer) => PanelContainer) => {
    onDocChange({
      ...doc,
      containers: doc.containers.map((c) => (c.id === cId ? updater(c) : c)),
    });
  };

  const addContainer = () => {
    const nextNum = doc.containers.length + 1;
    const newContainer: PanelContainer = {
      id: nextPanelId("pg"),
      title: isWebtoon ? `EPISODE ${nextNum}` : `PAGE ${nextNum}`,
      hook: "",
      panels: [
        {
          id: nextPanelId("pn"),
          shot: "Wide",
          height: "standard",
          visual: "",
          lines: [],
        },
      ],
    };
    onDocChange({ ...doc, containers: [...doc.containers, newContainer] });
  };

  const deleteContainer = (cId: string) => {
    if (doc.containers.length <= 1) return;
    onDocChange({ ...doc, containers: doc.containers.filter((c) => c.id !== cId) });
  };

  const addPanel = (cId: string, afterPanelId?: string) => {
    const newPanel: PanelItem = {
      id: nextPanelId("pn"),
      shot: "Medium",
      height: "standard",
      visual: "",
      lines: [],
    };
    updateContainer(cId, (c) => {
      if (!afterPanelId) return { ...c, panels: [...c.panels, newPanel] };
      const idx = c.panels.findIndex((p) => p.id === afterPanelId);
      const next = [...c.panels];
      next.splice(idx + 1, 0, newPanel);
      return { ...c, panels: next };
    });
  };

  const updatePanel = (cId: string, pId: string, updater: (p: PanelItem) => PanelItem) => {
    updateContainer(cId, (c) => ({
      ...c,
      panels: c.panels.map((p) => (p.id === pId ? updater(p) : p)),
    }));
  };

  const movePanel = (cId: string, pIdx: number, delta: -1 | 1) => {
    updateContainer(cId, (c) => {
      const target = pIdx + delta;
      if (target < 0 || target >= c.panels.length) return c;
      const next = [...c.panels];
      const [item] = next.splice(pIdx, 1);
      next.splice(target, 0, item);
      return { ...c, panels: next };
    });
  };

  const deletePanel = (cId: string, pId: string) => {
    updateContainer(cId, (c) => ({
      ...c,
      panels: c.panels.length > 1 ? c.panels.filter((p) => p.id !== pId) : c.panels,
    }));
  };

  const addLine = (cId: string, pId: string, kind: PanelLineKind) => {
    updatePanel(cId, pId, (p) => ({
      ...p,
      lines: [
        ...p.lines,
        {
          id: nextPanelId("ln"),
          kind,
          character: kind === "dialogue" ? "CHARACTER" : undefined,
          text: "",
        },
      ],
    }));
  };

  let runningPanelNum = 0;

  return (
    <div className="panel-script-stage">
      <div className="panel-doc-banner">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <input
            className="panel-doc-title-input"
            value={doc.title}
            onChange={(e) => onDocChange({ ...doc, title: e.target.value })}
            placeholder={isWebtoon ? "Webtoon Series Title" : "Comic Title"}
          />
          <span className="codex-cat-pill">
            {isWebtoon ? "Webtoon · Vertical Scroll" : "Print Comic · Full Script"}
          </span>
        </div>
        <div className="panel-doc-meta-row">
          <label>
            {isWebtoon ? "Episode #" : "Issue #"}
            <input
              className="field-input"
              style={{ width: 68, height: 26, padding: "0 8px" }}
              value={doc.issue_or_episode}
              onChange={(e) => onDocChange({ ...doc, issue_or_episode: e.target.value })}
            />
          </label>
          <label>
            Writer
            <input
              className="field-input"
              style={{ width: 170, height: 26, padding: "0 8px" }}
              value={doc.author}
              placeholder="Author Name"
              onChange={(e) => onDocChange({ ...doc, author: e.target.value })}
            />
          </label>
          <span style={{ fontSize: 11.5, color: "var(--text-muted)", marginLeft: "auto" }}>
            Budget: ≤{balloonMax} words/balloon · ≤{panelMax} words/panel
          </span>
        </div>
      </div>

      {doc.containers.map((container, cIdx) => {
        const pageNum = cIdx + 1;
        const isOddPage = pageNum % 2 === 1;
        return (
          <section
            key={container.id}
            data-block-id={container.id}
            className="panel-container-card"
          >
            <div className="panel-container-head">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                {isWebtoon ? (
                  <input
                    className="panel-container-title-input"
                    value={container.title}
                    onChange={(e) =>
                      updateContainer(container.id, (c) => ({ ...c, title: e.target.value }))
                    }
                    placeholder={`EPISODE ${pageNum}`}
                  />
                ) : (
                  <strong style={{ fontSize: 14 }}>
                    PAGE {pageNum}{" "}
                    <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>
                      ({container.panels.length}{" "}
                      {container.panels.length === 1 ? "Panel" : "Panels"})
                    </span>
                  </strong>
                )}

                {isWebtoon ? (
                  <span
                    className={`panel-budget-pill ${
                      container.panels.length >= 40 && container.panels.length <= 70 ? "good" : ""
                    }`}
                    title="Standard Webtoon episode: 40–70 panels (Drama) or 30–50 (Action)"
                  >
                    {container.panels.length} panels (target 40–70)
                  </span>
                ) : (
                  <span
                    className={`panel-turn-pill ${isOddPage ? "odd" : "even"}`}
                    title={
                      isOddPage
                        ? "Right-hand page: ideal for page-turn reveals & cliffhangers"
                        : "Left-hand page: ideal for setup & transitions"
                    }
                  >
                    {isOddPage ? "Odd · Right-hand (Reveal)" : "Even · Left-hand (Setup)"}
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: 4 }}>
                <button
                  className="tool-btn"
                  style={{ height: 26, border: "1px solid var(--border-subtle)" }}
                  onClick={() => addPanel(container.id)}
                >
                  <Plus size={12} />
                  <span>Panel</span>
                </button>
                {doc.containers.length > 1 && (
                  <button
                    className="icon-btn"
                    style={{ height: 26, color: "var(--danger)" }}
                    onClick={() => deleteContainer(container.id)}
                    title={isWebtoon ? "Delete Episode" : "Delete Page"} aria-label={isWebtoon ? "Delete Episode" : "Delete Page"}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {isWebtoon && (
              <input
                className="panel-hook-input"
                value={container.hook ?? ""}
                onChange={(e) =>
                  updateContainer(container.id, (c) => ({ ...c, hook: e.target.value }))
                }
                placeholder="Episode hook / cliffhanger logline..."
              />
            )}

            <div className="panel-list">
              {container.panels.map((panel, pIdx) => {
                runningPanelNum += 1;
                const displayNum = isWebtoon
                  ? String(runningPanelNum).padStart(2, "0")
                  : String(pIdx + 1);
                const panelTextWords = panel.lines.reduce(
                  (acc, l) => acc + (l.kind === "sfx" ? 0 : wordCount(l.text)),
                  0
                );
                const panelOver = panelTextWords > panelMax;

                return (
                  <div key={panel.id} data-block-id={panel.id}>
                    <div className="panel-item-card">
                      <div className="panel-item-head">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong className="panel-num-label">PANEL {displayNum}</strong>
                          <select
                            className="element-pill"
                            value={panel.shot}
                            onChange={(e) =>
                              updatePanel(container.id, panel.id, (p) => ({
                                ...p,
                                shot: e.target.value,
                              }))
                            }
                          >
                            {SHOTS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          {isWebtoon && (
                            <select
                              className="element-pill"
                              value={panel.height}
                              onChange={(e) =>
                                updatePanel(container.id, panel.id, (p) => ({
                                  ...p,
                                  height: e.target.value as PanelHeight,
                                }))
                              }
                              title="Vertical scroll panel height"
                            >
                              <option value="tight">Tight (Fast)</option>
                              <option value="standard">Standard</option>
                              <option value="tall">Tall (Reveal)</option>
                            </select>
                          )}
                          {panelTextWords > 0 && (
                            <span
                              className={`panel-budget-pill ${panelOver ? "over" : ""}`}
                              title="Total dialogue + caption words in this panel"
                            >
                              {panelTextWords}w{panelOver ? ` (>${panelMax})` : ""}
                            </span>
                          )}
                        </div>

                        <div style={{ display: "flex", gap: 2 }}>
                          <button
                            className="icon-btn"
                            style={{ height: 24, padding: "0 5px" }}
                            onClick={() => movePanel(container.id, pIdx, -1)}
                            disabled={pIdx === 0}
                            title="Move Panel Up" aria-label="Move Panel Up"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            className="icon-btn"
                            style={{ height: 24, padding: "0 5px" }}
                            onClick={() => movePanel(container.id, pIdx, 1)}
                            disabled={pIdx === container.panels.length - 1}
                            title="Move Panel Down" aria-label="Move Panel Down"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            className="icon-btn"
                            style={{ height: 24, padding: "0 5px" }}
                            onClick={() => addPanel(container.id, panel.id)}
                            title="Insert Panel Below" aria-label="Insert Panel Below"
                          >
                            <Plus size={12} />
                          </button>
                          <button
                            className="icon-btn"
                            style={{ height: 24, padding: "0 5px", color: "var(--danger)" }}
                            onClick={() => deletePanel(container.id, panel.id)}
                            title="Delete Panel" aria-label="Delete Panel"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      <textarea
                        className="panel-visual-input"
                        rows={2}
                        value={panel.visual}
                        onChange={(e) =>
                          updatePanel(container.id, panel.id, (p) => ({
                            ...p,
                            visual: e.target.value,
                          }))
                        }
                        placeholder="Visual description for the artist (framing, expression, setting, lighting)..."
                      />

                      {panel.lines.length > 0 && (
                        <div className="panel-lines-stack">
                          {panel.lines.map((line, lIdx) => {
                            const wc = wordCount(line.text);
                            const warn = line.kind !== "sfx" && wc > balloonWarn;
                            const over = line.kind !== "sfx" && wc > balloonMax;
                            return (
                              <div key={line.id} className="panel-line-row">
                                <span className="panel-line-num">{lIdx + 1}.</span>
                                {line.kind === "dialogue" ? (
                                  <input
                                    className="panel-char-input"
                                    value={line.character ?? ""}
                                    onChange={(e) =>
                                      updatePanel(container.id, panel.id, (p) => ({
                                        ...p,
                                        lines: p.lines.map((x) =>
                                          x.id === line.id
                                            ? { ...x, character: e.target.value.toUpperCase() }
                                            : x
                                        ),
                                      }))
                                    }
                                    placeholder="CHARACTER"
                                  />
                                ) : (
                                  <span className={`panel-kind-tag kind-${line.kind}`}>
                                    {line.kind === "caption" ? "CAPTION" : "SFX"}
                                  </span>
                                )}
                                <input
                                  className="panel-line-text"
                                  value={line.text}
                                  onChange={(e) =>
                                    updatePanel(container.id, panel.id, (p) => ({
                                      ...p,
                                      lines: p.lines.map((x) =>
                                        x.id === line.id ? { ...x, text: e.target.value } : x
                                      ),
                                    }))
                                  }
                                  placeholder={
                                    line.kind === "sfx"
                                      ? "KRA-KOOM!"
                                      : line.kind === "caption"
                                      ? "Narration / internal thought..."
                                      : "Dialogue line..."
                                  }
                                />
                                {line.kind !== "sfx" && wc > 0 && (
                                  <span
                                    className={`panel-wc-badge ${over ? "over" : warn ? "warn" : ""}`}
                                    title={`Balloon word count (target ≤${balloonMax})`}
                                  >
                                    {wc}w
                                  </span>
                                )}
                                <button
                                  className="icon-btn"
                                  style={{ height: 24, padding: "0 4px", opacity: 0.6 }}
                                  onClick={() =>
                                    updatePanel(container.id, panel.id, (p) => ({
                                      ...p,
                                      lines: p.lines.filter((x) => x.id !== line.id),
                                    }))
                                  }
                                  title="Remove line" aria-label="Remove line"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="panel-item-foot">
                        <button
                          className="sprint-mini-btn"
                          onClick={() => addLine(container.id, panel.id, "dialogue")}
                        >
                          <MessageSquare size={11} style={{ marginRight: 4 }} />
                          + Dialogue
                        </button>
                        <button
                          className="sprint-mini-btn"
                          onClick={() => addLine(container.id, panel.id, "caption")}
                        >
                          <Type size={11} style={{ marginRight: 4 }} />
                          + Caption
                        </button>
                        <button
                          className="sprint-mini-btn"
                          onClick={() => addLine(container.id, panel.id, "sfx")}
                        >
                          <Volume2 size={11} style={{ marginRight: 4 }} />
                          + SFX
                        </button>
                        {isWebtoon && (
                          <button
                            className="sprint-mini-btn"
                            style={{ marginLeft: "auto" }}
                            onClick={() =>
                              updatePanel(container.id, panel.id, (p) => {
                                if (!p.scrollGapAfter) return { ...p, scrollGapAfter: SCROLL_GAPS[0] };
                                const idx = SCROLL_GAPS.indexOf(p.scrollGapAfter);
                                if (idx < SCROLL_GAPS.length - 1) {
                                  return { ...p, scrollGapAfter: SCROLL_GAPS[idx + 1] };
                                }
                                return { ...p, scrollGapAfter: null };
                              })
                            }
                            title="Cycle vertical scroll gutter beat below this panel"
                          >
                            <Sparkles size={11} style={{ marginRight: 4 }} />
                            {panel.scrollGapAfter ? `Gap: ${panel.scrollGapAfter}` : "+ Scroll Gap"}
                          </button>
                        )}
                      </div>
                    </div>

                    {isWebtoon && panel.scrollGapAfter && (
                      <div className="webtoon-scroll-gap">
                        <span>{panel.scrollGapAfter}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <button className="panel-add-container-btn" onClick={addContainer}>
        <Plus size={15} />
        <span>{isWebtoon ? "Add Next Episode" : `Add Page ${doc.containers.length + 1}`}</span>
      </button>
    </div>
  );
}
