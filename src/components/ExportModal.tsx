import { useEffect, useState } from "react";
import { Copy, Download, X } from "lucide-react";
import { exportDocument } from "../bridge/tauriBridge";
import { serializeNovelToCleanHtml } from "../editor/panel/panelSerializer";
import {
  DocumentKind,
  DocumentPayload,
  NovelDoc,
  NovelLayout,
  NovelReports,
  PanelScriptDoc,
  PaperSize,
  ScreenplayDoc,
  ScreenplayReports,
} from "../types/luminis";

interface ExportModalProps {
  open: boolean;
  kind: DocumentKind;
  title: string;
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc;
  screenplayReports?: ScreenplayReports | null;
  novelReports?: NovelReports | null;
  excludedSceneIds?: string[];
  omittedSceneIds?: string[];
  onToggleExcludeScene?: (blockId: string) => void;
  paperSize: PaperSize;
  novelLayout: NovelLayout;
  showSceneNumbers: boolean;
  autoContd: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ExportModal({
  open,
  kind,
  title,
  doc,
  screenplayReports,
  novelReports,
  excludedSceneIds = [],
  omittedSceneIds = [],
  onToggleExcludeScene,
  paperSize,
  novelLayout,
  showSceneNumbers,
  autoContd,
  onClose,
  onNotify,
}: ExportModalProps) {
  const panelDoc = kind === "panel" ? (doc as PanelScriptDoc) : null;
  const isWebtoonPanel = panelDoc?.format === "webtoon";

  const [format, setFormat] = useState<
    "pdf" | "fdx" | "epub" | "docx" | "fountain" | "markdown" | "txt"
  >("pdf");
  const [exportPaper, setExportPaper] = useState<PaperSize>(paperSize);
  const [exportNovelLayout, setExportNovelLayout] = useState<NovelLayout>(
    novelLayout === "flow" ? "book" : novelLayout
  );
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [pageBreakPerComicPage, setPageBreakPerComicPage] = useState(!isWebtoonPanel);
  const [expSceneNumbers, setExpSceneNumbers] = useState(showSceneNumbers);
  const [expAutoContd, setExpAutoContd] = useState(autoContd);
  const [expMoreContd, setExpMoreContd] = useState(true);
  const [watermark, setWatermark] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormat("pdf");
    setExportPaper(paperSize);
    setExportNovelLayout(novelLayout === "flow" ? "book" : novelLayout);
    setPageBreakPerComicPage(!isWebtoonPanel);
  }, [open, kind, isWebtoonPanel, paperSize, novelLayout]);

  if (!open) return null;

  const formats: { id: typeof format; label: string; desc: string }[] =
    kind === "screenplay"
      ? [
          {
            id: "pdf",
            label: "Industry PDF",
            desc: "Courier Prime 12pt, WGA margins, Title Page",
          },
          {
            id: "fdx",
            label: "Final Draft (.fdx)",
            desc: "Compatible with Final Draft 11–13",
          },
          {
            id: "docx",
            label: "Word (.docx)",
            desc: "Formatted script paragraphs & dual columns",
          },
          {
            id: "fountain",
            label: "Fountain (.fountain)",
            desc: "Clean plain-text screenplay source",
          },
        ]
      : kind === "panel"
      ? [
          {
            id: "pdf",
            label: isWebtoonPanel
              ? "Webtoon Script PDF (.pdf)"
              : "Comic Panel Script PDF (.pdf)",
            desc: isWebtoonPanel
              ? "Porter / Dark Horse Courier layout, auto-numbered panels & scroll cues"
              : "Porter / Dark Horse Courier layout, PAGE headers, inline Panel N. & flush-left dialogue",
          },
          {
            id: "txt",
            label: "Formatted Panel Script (.txt)",
            desc: "Artist-ready plain-text script with page/episode & panel numbering",
          },
          {
            id: "markdown",
            label: "Luminis Prosa Source (.md)",
            desc: "Round-trip plain-text Markdown with YAML frontmatter",
          },
        ]
      : [
          {
            id: "pdf",
            label: "Print / Manuscript PDF",
            desc: "Trade 6×9 Book or Shunn Manuscript",
          },
          {
            id: "epub",
            label: "EPUB 3 (.epub)",
            desc: "E-book with cover, chapter navigation & styling",
          },
          {
            id: "docx",
            label: "Word (.docx)",
            desc: "Submission or book-formatted manuscript",
          },
          {
            id: "markdown",
            label: "Markdown (.md)",
            desc: "Single-file manuscript with frontmatter",
          },
        ];

  const handleExport = async () => {
    setBusy(true);
    try {
      const payload: DocumentPayload =
        kind === "screenplay"
          ? { kind: "screenplay", doc: doc as ScreenplayDoc }
          : kind === "panel"
          ? { kind: "panel", doc: doc as PanelScriptDoc }
          : { kind: "novel", doc: doc as NovelDoc };
      const out = await exportDocument({
        format,
        kind,
        document: payload,
        suggestedTitle: title,
        paperSize: exportPaper,
        novelLayout: exportNovelLayout,
        showSceneNumbers: expSceneNumbers,
        autoContd: expAutoContd,
        showMoreContd: expMoreContd,
        includeTitlePage,
        watermark,
        excludedSceneIds,
        omittedSceneIds,
        pageBreakPerComicPage,
      });
      if (out) {
        onNotify(`Exported: ${out}`);
        onClose();
      }
    } catch (e) {
      onNotify(`Export failed: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal-card"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Export Document"
      >
        <div className="modal-header">
          <span style={{ fontWeight: 600, fontSize: 14 }}>Compile &amp; Export — {title}</span>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="form-stack" style={{ maxHeight: "74vh", overflowY: "auto", paddingRight: 4 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 650, color: "var(--text-muted)" }}>
              PRESETS:
            </span>
            {kind === "screenplay" ? (
              <>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setExpSceneNumbers(false);
                    setWatermark("");
                  }}
                >
                  Spec Submission
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setExpSceneNumbers(true);
                    setWatermark("TABLE READ");
                  }}
                >
                  Table Read
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setExpSceneNumbers(true);
                    setWatermark("CONFIDENTIAL");
                  }}
                >
                  Production Draft
                </button>
              </>
            ) : kind === "panel" ? (
              <>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setPageBreakPerComicPage(!isWebtoonPanel);
                    setWatermark("");
                  }}
                >
                  Artist &amp; Letterer PDF
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setPageBreakPerComicPage(false);
                    setWatermark("");
                  }}
                >
                  Compact Continuous PDF
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setIncludeTitlePage(true);
                    setPageBreakPerComicPage(!isWebtoonPanel);
                    setWatermark("FIRST DRAFT");
                  }}
                >
                  Editorial Review
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("docx");
                    setExportNovelLayout("shunn");
                    setIncludeTitlePage(true);
                    setWatermark("");
                  }}
                >
                  Agent Submission (Shunn)
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("pdf");
                    setExportNovelLayout("book");
                    setIncludeTitlePage(true);
                    setWatermark("");
                  }}
                >
                  Trade Paperback (6×9)
                </button>
                <button
                  type="button"
                  className="element-pill"
                  onClick={() => {
                    setFormat("epub");
                    setIncludeTitlePage(true);
                    setWatermark("");
                  }}
                >
                  E-Book (EPUB 3)
                </button>
              </>
            )}
          </div>

          {formats.map((f) => (
            <label
              key={f.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                padding: "9px 11px",
                borderRadius: "var(--radius-sm)",
                border: `1px solid ${
                  format === f.id ? "var(--accent)" : "var(--border-subtle)"
                }`,
                background: format === f.id ? "var(--accent-soft)" : "var(--bg-page)",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="export-format"
                checked={format === f.id}
                onChange={() => setFormat(f.id)}
                style={{ marginTop: 2 }}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>{f.label}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{f.desc}</div>
              </div>
            </label>
          ))}

          {(kind === "screenplay" || kind === "panel") &&
            (format === "pdf" || format === "docx") && (
              <label className="field-label">
                Paper Size
                <select
                  className="field-input"
                  value={exportPaper}
                  onChange={(e) => setExportPaper(e.target.value as PaperSize)}
                >
                  <option value="us_letter">US Letter (8.5 × 11 in)</option>
                  <option value="a4">A4 (210 × 297 mm)</option>
                </select>
              </label>
            )}

          {kind === "novel" && (format === "pdf" || format === "docx") && (
            <label className="field-label">
              Manuscript Preset
              <select
                className="field-input"
                value={exportNovelLayout}
                onChange={(e) => setExportNovelLayout(e.target.value as NovelLayout)}
              >
                <option value="book">Trade Book (6 × 9 in, Serif)</option>
                <option value="shunn">Shunn Standard Manuscript (Courier 12pt)</option>
              </select>
            </label>
          )}

          {format === "pdf" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-panel)",
              }}
            >
              <label className="field-label">
                Watermark (Optional)
                <input
                  className="field-input"
                  placeholder="e.g. CONFIDENTIAL or FIRST DRAFT"
                  value={watermark}
                  onChange={(e) => setWatermark(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {["", "CONFIDENTIAL", "FIRST DRAFT", "TABLE READ"].map((preset) => (
                  <button
                    key={preset || "none"}
                    type="button"
                    className={`element-pill ${watermark === preset ? "active" : ""}`}
                    onClick={() => setWatermark(preset)}
                  >
                    {preset || "None"}
                  </button>
                ))}
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={includeTitlePage}
                  onChange={(e) => setIncludeTitlePage(e.target.checked)}
                />
                <span>
                  {kind === "novel"
                    ? "Include Cover / Title Page"
                    : "Include Title Page"}
                </span>
              </label>

              {kind === "panel" && !isWebtoonPanel && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={pageBreakPerComicPage}
                    onChange={(e) => setPageBreakPerComicPage(e.target.checked)}
                  />
                  <span>Start each comic page on a new PDF page</span>
                </label>
              )}

              {kind === "screenplay" && (
                <>
                  <label
                    style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                  >
                    <input
                      type="checkbox"
                      checked={expSceneNumbers}
                      onChange={(e) => setExpSceneNumbers(e.target.checked)}
                    />
                    <span>Print Scene Numbers</span>
                  </label>
                  <label
                    style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                  >
                    <input
                      type="checkbox"
                      checked={expAutoContd}
                      onChange={(e) => setExpAutoContd(e.target.checked)}
                    />
                    <span>Auto Character (CONT&apos;D) across action</span>
                  </label>
                  <label
                    style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                  >
                    <input
                      type="checkbox"
                      checked={expMoreContd}
                      onChange={(e) => setExpMoreContd(e.target.checked)}
                    />
                    <span>Show (MORE) / (CONT&apos;D) on page splits</span>
                  </label>
                </>
              )}
            </div>
          )}

          {onToggleExcludeScene && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 5,
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-panel)",
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 650, color: "var(--text-muted)" }}>
                SECTIONS TO COMPILE ({excludedSceneIds.length} excluded
                {omittedSceneIds.length > 0 ? ` · ${omittedSceneIds.length} omitted` : ""})
              </div>
              <div style={{ maxHeight: 130, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                {(kind === "screenplay"
                  ? (screenplayReports?.cards ?? []).map((c) => ({
                      id: c.block_id,
                      label: `${c.scene_number ? `#${c.scene_number} ` : ""}${c.heading}`,
                    }))
                  : kind === "panel"
                  ? (panelDoc?.containers ?? []).map((c, idx) => ({
                      id: c.id,
                      label: isWebtoonPanel
                        ? `${c.title || `EPISODE ${idx + 1}`} (${c.panels.length} panels)`
                        : `PAGE ${idx + 1} (${c.panels.length} ${
                            c.panels.length === 1 ? "panel" : "panels"
                          })`,
                    }))
                  : (novelReports?.cards ?? []).map((c) => ({
                      id: c.block_id,
                      label: c.title,
                    }))
                ).map((item) => {
                  const excluded = excludedSceneIds.includes(item.id);
                  const omitted = omittedSceneIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 11.5,
                        opacity: excluded ? 0.5 : 1,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={!excluded}
                        onChange={() => onToggleExcludeScene(item.id)}
                      />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.label}
                        {omitted ? " [OMITTED]" : ""}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 4 }}>
            <div>
              {kind === "novel" && (
                <button
                  type="button"
                  className="tool-btn"
                  style={{ border: "1px solid var(--border-subtle)" }}
                  onClick={() => {
                    const html = serializeNovelToCleanHtml(doc as NovelDoc);
                    navigator.clipboard?.writeText(html);
                    onNotify("Copied clean HTML for Royal Road / Wattpad / Substack");
                  }}
                >
                  <Copy size={13} />
                  <span>Copy Web Novel HTML</span>
                </button>
              )}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="tool-btn" onClick={onClose}>
                Cancel
              </button>
              <button className="primary-btn" onClick={handleExport} disabled={busy}>
                <Download size={14} />
                <span>{busy ? "Compiling..." : "Compile & Export"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
