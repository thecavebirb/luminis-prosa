import { countPanelScriptStats } from "../editor/panel/formatters";
import { PanelFormat, PanelScriptDoc, PaperSize } from "../types/luminis";

interface PanelTitlePageViewProps {
  doc: PanelScriptDoc;
  paperSize: PaperSize;
  onUpdate: (next: PanelScriptDoc) => void;
}

export function PanelTitlePageView({
  doc,
  paperSize,
  onUpdate,
}: PanelTitlePageViewProps) {
  const isWebtoon = doc.format === "webtoon";
  const stats = countPanelScriptStats(doc);
  const patchDoc = (patch: Partial<PanelScriptDoc>) => onUpdate({ ...doc, ...patch });

  return (
    <div className="cover-stage">
      <div
        className={`cover-screenplay-sheet ${paperSize === "a4" ? "paper-a4" : ""}`}
      >
        <div className="cover-sp-center">
          <input
            className="cover-sp-input cover-sp-title"
            placeholder={isWebtoon ? "UNTITLED WEBTOON" : "UNTITLED COMIC"}
            value={doc.title}
            onChange={(e) => patchDoc({ title: e.target.value })}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              margin: "4px 0 12px",
            }}
          >
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              {isWebtoon ? "EPISODE #" : "ISSUE #"}
            </span>
            <input
              className="cover-sp-input"
              style={{ width: 90, textAlign: "left" }}
              placeholder="1"
              value={doc.issue_or_episode}
              onChange={(e) => patchDoc({ issue_or_episode: e.target.value })}
            />
          </div>
          <div
            style={{
              fontSize: 13,
              color: "var(--text-secondary)",
              marginBottom: 4,
            }}
          >
            Written by
          </div>
          <input
            className="cover-sp-input cover-sp-author"
            placeholder="Writer Name"
            value={doc.author}
            onChange={(e) => patchDoc({ author: e.target.value })}
          />
          <div
            style={{
              marginTop: 18,
              display: "flex",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <button
              type="button"
              className={`element-pill ${doc.format === "comic" ? "active" : ""}`}
              onClick={() => patchDoc({ format: "comic" as PanelFormat })}
            >
              Print Comic · Full Script
            </button>
            <button
              type="button"
              className={`element-pill ${doc.format === "webtoon" ? "active" : ""}`}
              onClick={() => patchDoc({ format: "webtoon" as PanelFormat })}
            >
              Webtoon · Vertical Scroll
            </button>
          </div>
        </div>

        <div className="cover-sp-bottom">
          <div
            style={{
              fontSize: 12.5,
              lineHeight: 1.6,
              color: "var(--text-secondary)",
            }}
          >
            <div>
              {isWebtoon ? "Episodes" : "Comic Pages"}: {stats.containers}
            </div>
            <div>Total Panels: {stats.panels}</div>
            <div>Script Words: {stats.words.toLocaleString()}</div>
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--text-muted)",
              textAlign: "right",
            }}
          >
            {isWebtoon ? "WEBTOON · VERTICAL SCROLL" : "PRINT COMIC · FULL SCRIPT"}
          </div>
        </div>
      </div>
    </div>
  );
}
