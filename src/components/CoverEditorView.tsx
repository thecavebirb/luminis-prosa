import { Download, Image as ImageIcon, Trash2 } from "lucide-react";
import { pickCoverImage } from "../bridge/tauriBridge";
import {
  DocumentKind,
  NovelDoc,
  NovelMetadata,
  PanelFormat,
  PanelScriptDoc,
  PaperSize,
  ScreenplayDoc,
  TitlePageEntry,
} from "../types/luminis";
import { countPanelScriptStats } from "../editor/panel/panelSerializer";

interface CoverEditorViewProps {
  kind: DocumentKind;
  doc: ScreenplayDoc | NovelDoc | PanelScriptDoc;
  paperSize: PaperSize;
  onUpdateScreenplayTitlePage: (entries: TitlePageEntry[]) => void;
  onUpdateNovelMetadata: (meta: NovelMetadata) => void;
  onUpdatePanelDoc?: (next: PanelScriptDoc) => void;
  onNotify: (msg: string) => void;
}

const COVER_PRESETS: {
  name: string;
  bg: string;
  text: string;
  accent: string;
}[] = [
  { name: "Ivory & Rust", bg: "#FAF7F0", text: "#1E1C1A", accent: "#8C4A1E" },
  { name: "Deep Slate", bg: "#1B222A", text: "#F6F3EB", accent: "#C79A5B" },
  { name: "Forest Cloth", bg: "#1E332D", text: "#F4F1E8", accent: "#D1A967" },
  { name: "Oxblood", bg: "#3A181B", text: "#FAF2E8", accent: "#D9B277" },
  { name: "Warm Linen", bg: "#ECE2CE", text: "#2B2118", accent: "#2A5C55" },
];

export function CoverEditorView({
  kind,
  doc,
  paperSize,
  onUpdateScreenplayTitlePage,
  onUpdateNovelMetadata,
  onUpdatePanelDoc,
  onNotify,
}: CoverEditorViewProps) {
  if (kind === "panel") {
    const pn = doc as PanelScriptDoc;
    const isWebtoon = pn.format === "webtoon";
    const stats = countPanelScriptStats(pn);
    const updatePanel = (patch: Partial<PanelScriptDoc>) => {
      onUpdatePanelDoc?.({ ...pn, ...patch });
    };

    return (
      <div className="cover-stage">
        <div
          className={`cover-screenplay-sheet ${
            paperSize === "a4" ? "paper-a4" : ""
          }`}
        >
          <div className="cover-sp-center">
            <input
              className="cover-sp-input cover-sp-title"
              placeholder={isWebtoon ? "UNTITLED WEBTOON" : "UNTITLED COMIC"}
              value={pn.title}
              onChange={(e) => updatePanel({ title: e.target.value })}
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, margin: "4px 0 12px" }}>
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                {isWebtoon ? "EPISODE #" : "ISSUE #"}
              </span>
              <input
                className="cover-sp-input"
                style={{ width: 90, textAlign: "left" }}
                placeholder="1"
                value={pn.issue_or_episode}
                onChange={(e) => updatePanel({ issue_or_episode: e.target.value })}
              />
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 4 }}>
              Written by
            </div>
            <input
              className="cover-sp-input cover-sp-author"
              placeholder="Writer Name"
              value={pn.author}
              onChange={(e) => updatePanel({ author: e.target.value })}
            />
            <div style={{ marginTop: 18, display: "flex", justifyContent: "center", gap: 8 }}>
              <button
                type="button"
                className={`element-pill ${pn.format === "comic" ? "active" : ""}`}
                onClick={() => updatePanel({ format: "comic" as PanelFormat })}
              >
                Print Comic · Full Script
              </button>
              <button
                type="button"
                className={`element-pill ${pn.format === "webtoon" ? "active" : ""}`}
                onClick={() => updatePanel({ format: "webtoon" as PanelFormat })}
              >
                Webtoon · Vertical Scroll
              </button>
            </div>
          </div>

          <div className="cover-sp-bottom">
            <div style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--text-secondary)" }}>
              <div>
                {isWebtoon ? "Episodes" : "Comic Pages"}: {stats.containers}
              </div>
              <div>Total Panels: {stats.panels}</div>
              <div>Script Words: {stats.words.toLocaleString()}</div>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-muted)", textAlign: "right" }}>
              {isWebtoon ? "WEBTOON · VERTICAL SCROLL" : "PRINT COMIC · FULL SCRIPT"}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (kind === "screenplay") {
    const sp = doc as ScreenplayDoc;
    const getVal = (key: string) =>
      sp.title_page.find((e) => e.key.toLowerCase() === key.toLowerCase())?.values.join(
        "\n"
      ) ?? "";

    const setVal = (key: string, raw: string) => {
      const next = sp.title_page.map((e) => ({ ...e, values: [...e.values] }));
      const idx = next.findIndex((e) => e.key.toLowerCase() === key.toLowerCase());
      const values = raw
        .split("\n")
        .map((s) => s.trimEnd())
        .filter((s, _i, arr) => s.length > 0 || arr.length === 1);
      if (idx >= 0) {
        if (!raw.trim()) next.splice(idx, 1);
        else next[idx].values = values;
      } else if (raw.trim()) {
        next.push({ key, values });
      }
      onUpdateScreenplayTitlePage(next);
    };

    return (
      <div className="cover-stage">
        <div
          className={`cover-screenplay-sheet ${
            paperSize === "a4" ? "paper-a4" : ""
          }`}
        >
          <div className="cover-sp-center">
            <input
              className="cover-sp-input cover-sp-title"
              placeholder="UNTITLED SCREENPLAY"
              value={getVal("Title")}
              onChange={(e) => setVal("Title", e.target.value)}
            />
            <input
              className="cover-sp-input cover-sp-credit"
              placeholder="Written by"
              value={getVal("Credit")}
              onChange={(e) => setVal("Credit", e.target.value)}
            />
            <input
              className="cover-sp-input cover-sp-author"
              placeholder="Author Name"
              value={getVal("Author")}
              onChange={(e) => setVal("Author", e.target.value)}
            />
            <input
              className="cover-sp-input cover-sp-source"
              placeholder="Based on... (optional)"
              value={getVal("Source")}
              onChange={(e) => setVal("Source", e.target.value)}
            />
          </div>

          <div className="cover-sp-bottom">
            <textarea
              className="cover-sp-textarea"
              placeholder={"Contact details\nEmail / Representation"}
              value={getVal("Contact")}
              onChange={(e) => setVal("Contact", e.target.value)}
            />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <input
                className="cover-sp-input"
                style={{ textAlign: "right", width: 220 }}
                placeholder="Draft date"
                value={getVal("Draft date")}
                onChange={(e) => setVal("Draft date", e.target.value)}
              />
              <input
                className="cover-sp-input"
                style={{ textAlign: "right", width: 220 }}
                placeholder="Copyright / WGA #"
                value={getVal("Copyright")}
                onChange={(e) => setVal("Copyright", e.target.value)}
              />
              <button
                className="tool-btn"
                style={{ fontSize: 11 }}
                onClick={() =>
                  setVal(
                    "Draft date",
                    new Date().toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })
                  )
                }
              >
                Insert Today&apos;s Date
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const nv = doc as NovelDoc;
  const meta = nv.metadata;
  const style = meta.cover_style || "typographic";
  const bg = meta.cover_bg || "#FAF7F0";
  const text = meta.cover_text || "#1E1C1A";
  const accent = meta.cover_accent || "#8C4A1E";
  const coverImage = meta.cover_image || "";

  const update = (patch: Partial<NovelMetadata>) => {
    onUpdateNovelMetadata({ ...meta, ...patch });
  };

  const handleUploadImage = async () => {
    const res = await pickCoverImage();
    if (!res) return;
    if (!res.startsWith("data:") && res.length > 0) {
      update({ cover_image: res });
      onNotify("Cover image linked (preview renders data URLs in browser)");
      return;
    }
    update({ cover_image: res });
    onNotify("Cover image updated");
  };

  const handleDownloadCoverPng = async () => {
    const w = 1200;
    const h = 1800;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (coverImage && coverImage.startsWith("data:")) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          if (style === "full_bleed") {
            ctx.drawImage(img, 0, 0, w, h);
            ctx.fillStyle = "rgba(15, 14, 12, 0.36)";
            ctx.fillRect(0, 0, w, h);
          } else {
            ctx.drawImage(img, 180, 760, w - 360, 560);
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = coverImage;
      });
    }

    if (style === "framed") {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(72, 72, w - 144, h - 144);
      ctx.lineWidth = 2;
      ctx.strokeRect(92, 92, w - 184, h - 184);
    } else if (style === "band") {
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.24, w, h * 0.28);
    }

    const titleColor =
      style === "band" || (style === "full_bleed" && coverImage)
        ? "#FCF9F2"
        : text;
    ctx.fillStyle = titleColor;
    ctx.textAlign = "center";
    ctx.font = '700 78px "Gentium Book Plus", Georgia, serif';
    const titleY = style === "band" ? h * 0.37 : h * 0.31;
    ctx.fillText(meta.title || "Untitled Novel", w * 0.5, titleY, w - 180);

    if (meta.subtitle) {
      ctx.font = 'italic 38px "Gentium Book Plus", Georgia, serif';
      ctx.fillText(meta.subtitle, w * 0.5, titleY + 64, w - 220);
    }

    if (meta.author) {
      ctx.fillStyle = style === "full_bleed" && coverImage ? "#FCF9F2" : text;
      ctx.font = '400 40px "Gentium Book Plus", Georgia, serif';
      ctx.fillText(meta.author, w * 0.5, h * 0.86, w - 200);
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(meta.title || "cover").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-cover.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify("Downloaded 1200×1800 cover PNG");
    }, "image/png");
  };

  const titleOnBandOrPhoto =
    style === "band" || (style === "full_bleed" && Boolean(coverImage));

  return (
    <div className="cover-stage">
      <div className="cover-designer-layout">
        {/* Live 6x9 Cover Preview */}
        <div
          className="cover-book-preview"
          style={{ backgroundColor: bg, color: text }}
        >
          {coverImage && coverImage.startsWith("data:") && style === "full_bleed" && (
            <>
              <img className="cover-bg-img" src={coverImage} alt="Book cover" />
              <div className="cover-scrim" />
            </>
          )}

          {style === "framed" && (
            <div className="cover-frame-outer" style={{ borderColor: accent }}>
              <div className="cover-frame-inner" style={{ borderColor: accent }} />
            </div>
          )}

          {style === "band" && (
            <div className="cover-band-bar" style={{ backgroundColor: accent }} />
          )}

          <div
            className="cover-book-header"
            style={{
              color: titleOnBandOrPhoto ? "#FCF9F2" : text,
              top: style === "band" ? "29%" : "22%",
            }}
          >
            <div className="cover-book-title">{meta.title || "Untitled Novel"}</div>
            {meta.subtitle && <div className="cover-book-subtitle">{meta.subtitle}</div>}
          </div>

          {coverImage && coverImage.startsWith("data:") && style !== "full_bleed" && (
            <div className="cover-art-slot">
              <img src={coverImage} alt="Cover art" />
            </div>
          )}

          <div
            className="cover-book-author"
            style={{ color: style === "full_bleed" && coverImage ? "#FCF9F2" : text }}
          >
            {meta.author || "Author Name"}
          </div>
        </div>

        {/* Cover Controls */}
        <div className="cover-controls">
          <div style={{ fontWeight: 650, fontSize: 14, marginBottom: 4 }}>
            Book Cover Designer (6 × 9 in)
          </div>

          <label className="field-label">
            Title
            <input
              className="field-input"
              value={meta.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <label className="field-label">
            Subtitle
            <input
              className="field-input"
              value={meta.subtitle}
              onChange={(e) => update({ subtitle: e.target.value })}
            />
          </label>
          <label className="field-label">
            Author
            <input
              className="field-input"
              value={meta.author}
              onChange={(e) => update({ author: e.target.value })}
            />
          </label>

          <label className="field-label">
            Template Style
            <select
              className="field-input"
              value={style}
              onChange={(e) => update({ cover_style: e.target.value })}
            >
              <option value="typographic">Typographic (Minimal)</option>
              <option value="framed">Framed (Double Rule)</option>
              <option value="band">Accent Band</option>
              <option value="full_bleed">Full-Bleed Image</option>
            </select>
          </label>

          <div>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 550,
                color: "var(--text-secondary)",
                marginBottom: 6,
              }}
            >
              Palette Presets
            </div>
            <div className="swatch-row">
              {COVER_PRESETS.map((p) => (
                <button
                  key={p.name}
                  className="swatch-btn"
                  title={p.name}
                  onClick={() =>
                    update({ cover_bg: p.bg, cover_text: p.text, cover_accent: p.accent })
                  }
                  style={{ background: p.bg, borderColor: p.accent }}
                >
                  <span style={{ background: p.accent }} />
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <label className="field-label">
              Paper
              <input
                type="color"
                value={bg}
                onChange={(e) => update({ cover_bg: e.target.value })}
                style={{ width: "100%", height: 30, padding: 2, borderRadius: 6 }}
              />
            </label>
            <label className="field-label">
              Ink
              <input
                type="color"
                value={text}
                onChange={(e) => update({ cover_text: e.target.value })}
                style={{ width: "100%", height: 30, padding: 2, borderRadius: 6 }}
              />
            </label>
            <label className="field-label">
              Accent
              <input
                type="color"
                value={accent}
                onChange={(e) => update({ cover_accent: e.target.value })}
                style={{ width: "100%", height: 30, padding: 2, borderRadius: 6 }}
              />
            </label>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            <button className="tool-btn" onClick={handleUploadImage}>
              <ImageIcon size={14} />
              <span>{coverImage ? "Replace Image" : "Upload Cover Image"}</span>
            </button>
            {coverImage && (
              <button
                className="tool-btn"
                style={{ color: "var(--danger)" }}
                onClick={() => update({ cover_image: "" })}
              >
                <Trash2 size={14} />
                <span>Remove</span>
              </button>
            )}
          </div>

          <button
            className="primary-btn"
            style={{ justifyContent: "center", marginTop: 6 }}
            onClick={handleDownloadCoverPng}
          >
            <Download size={14} />
            <span>Download Cover PNG (1200×1800)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
