import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  X,
} from "lucide-react";
import {
  generateAnimaticMp4Bytes,
  generatePanelImagesExport,
  generateStoryboardPdfBytes,
  resolveImageExportPanels,
  resolveMp4Dimensions,
  sanitizeFilename,
  saveExportBytes,
  saveExportDirectoryFiles,
  type FrameBackground,
  type ImageCameraMode,
  type ImageExportFormat,
  type ImageExportPackaging,
  type ImageExportScope,
  type ImageNamingPattern,
  type Mp4QualityPreset,
  type Mp4ResolutionPreset,
  type PdfCameraFraming,
  type PdfPaperSize,
  type PdfStoryboardLayout,
} from "../export";
import {
  flattenPanels,
  formatTimecode,
  getTotalFrames,
  useBoardStore,
} from "../store/useBoardStore";

export type ExportTab = "pdf" | "mp4" | "images";

interface BoardExportModalProps {
  initialTab?: ExportTab;
  initialImageScope?: ImageExportScope;
  onClose: () => void;
}

const PDF_LAYOUTS: {
  id: PdfStoryboardLayout;
  title: string;
  desc: string;
  perPage: number;
  orient: string;
}[] = [
  {
    id: "3-panel-vertical",
    title: "3 Panels Vertical",
    desc: "Classic studio handout · Art left, Dialogue / Action / Camera right",
    perPage: 3,
    orient: "Portrait",
  },
  {
    id: "2x2-grid",
    title: "2×2 Contact Sheet",
    desc: "4 panels per page with captions underneath",
    perPage: 4,
    orient: "Landscape",
  },
  {
    id: "3x2-grid",
    title: "3×2 Overview",
    desc: "6 panels per page for quick sequence review",
    perPage: 6,
    orient: "Landscape",
  },
  {
    id: "1-panel-full",
    title: "1 Panel Full Page",
    desc: "Large director / pitch frame with 3-column notes strip",
    perPage: 1,
    orient: "Landscape",
  },
];

export function BoardExportModal({
  initialTab = "pdf",
  initialImageScope = "all",
  onClose,
}: BoardExportModalProps) {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);

  const [tab, setTab] = useState<ExportTab>(initialTab);

  // ---- 1. PDF Options ----
  const [pdfLayout, setPdfLayout] =
    useState<PdfStoryboardLayout>("3-panel-vertical");
  const [pdfPaper, setPdfPaper] = useState<PdfPaperSize>("letter");
  const [pdfCoverPage, setPdfCoverPage] = useState(true);
  const [pdfSceneBreaks, setPdfSceneBreaks] = useState(false);
  const [pdfCameraFraming, setPdfCameraFraming] =
    useState<PdfCameraFraming>("overlay");
  const [pdfDialogue, setPdfDialogue] = useState(true);
  const [pdfAction, setPdfAction] = useState(true);
  const [pdfCameraNotes, setPdfCameraNotes] = useState(true);
  const [pdfTimecode, setPdfTimecode] = useState(true);
  const [pdfSafeGuides, setPdfSafeGuides] = useState(false);
  const [pdfWatermark, setPdfWatermark] = useState("");

  // ---- 2. MP4 Options ----
  const [mp4Res, setMp4Res] = useState<Mp4ResolutionPreset>("native");
  const [mp4Quality, setMp4Quality] = useState<Mp4QualityPreset>("standard");
  const [mp4Audio, setMp4Audio] = useState(true);
  const [mp4PanelCode, setMp4PanelCode] = useState(true);
  const [mp4Timecode, setMp4Timecode] = useState(true);
  const [mp4Dialogue, setMp4Dialogue] = useState(true);
  const [mp4SafeGuides, setMp4SafeGuides] = useState(false);

  // ---- 3. PNG / JPG Options ----
  const [imgFormat, setImgFormat] = useState<ImageExportFormat>("png");
  const [imgJpgQuality, setImgJpgQuality] = useState(92);
  const [imgBg, setImgBg] = useState<FrameBackground>("paper");
  const [imgScope, setImgScope] = useState<ImageExportScope>(initialImageScope);
  const [selectedPanelIds, setSelectedPanelIds] = useState<string[]>(() =>
    activePanelId ? [activePanelId] : []
  );
  const [imgPackaging, setImgPackaging] =
    useState<ImageExportPackaging>("individual");
  const [imgScale, setImgScale] = useState<0.5 | 1 | 2>(1);
  const [imgCameraMode, setImgCameraMode] = useState<ImageCameraMode>("camera");
  const [imgCameraOverlay, setImgCameraOverlay] = useState(false);
  const [imgSafeGuides, setImgSafeGuides] = useState(false);
  const [imgPanelCode, setImgPanelCode] = useState(false);
  const [imgDialogue, setImgDialogue] = useState(false);
  const [imgNaming, setImgNaming] =
    useState<ImageNamingPattern>("index-scene-panel");

  // ---- Export Run State ----
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setImgScope(initialImageScope);
  }, [initialImageScope]);

  useEffect(() => {
    if (imgFormat === "jpg" && imgBg === "transparent") {
      setImgBg("white");
    }
  }, [imgFormat, imgBg]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (busy) {
          abortRef.current?.abort();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const flattened = useMemo(() => flattenPanels(project), [project]);
  const totalFrames = useMemo(() => getTotalFrames(project), [project]);
  const fps = Math.max(1, project.fps);

  const audioClipCount = useMemo(
    () =>
      project.audioTracks.reduce(
        (acc, t) => acc + t.clips.filter((c) => !!c.objectUrl).length,
        0
      ),
    [project.audioTracks]
  );

  const mp4Dims = useMemo(
    () => resolveMp4Dimensions(project, mp4Res),
    [project, mp4Res]
  );

  const activeEntry = useMemo(
    () => flattened.find((f) => f.panel.id === activePanelId) ?? flattened[0],
    [flattened, activePanelId]
  );

  const activeScenePanelsCount = useMemo(
    () => resolveImageExportPanels(project, "scene", activePanelId).length,
    [project, activePanelId]
  );

  const scopedImagePanels = useMemo(
    () =>
      resolveImageExportPanels(
        project,
        imgScope,
        activePanelId,
        selectedPanelIds
      ),
    [project, imgScope, activePanelId, selectedPanelIds]
  );

  const togglePickedPanel = (panelId: string) => {
    setSelectedPanelIds((prev) =>
      prev.includes(panelId)
        ? prev.filter((id) => id !== panelId)
        : [...prev, panelId]
    );
  };

  const estimatedImageCount = useMemo(() => {
    if (imgCameraMode !== "start-end") return scopedImagePanels.length;
    return scopedImagePanels.reduce(
      (acc, entry) => acc + (entry.panel.cameraKeyframes.length >= 2 ? 2 : 1),
      0
    );
  }, [scopedImagePanels, imgCameraMode]);

  const pdfMeta = useMemo(() => {
    const spec =
      PDF_LAYOUTS.find((l) => l.id === pdfLayout) ?? PDF_LAYOUTS[0];
    let sheetPages = 0;
    if (pdfSceneBreaks) {
      for (const sc of project.scenes) {
        if (sc.panels.length === 0) continue;
        sheetPages += Math.ceil(sc.panels.length / spec.perPage);
      }
    } else {
      sheetPages = Math.ceil(flattened.length / spec.perPage);
    }
    const total = sheetPages + (pdfCoverPage ? 1 : 0);
    return {
      totalPages: total,
      orient: spec.orient,
      paperLabel: pdfPaper === "a4" ? "A4" : "US Letter",
    };
  }, [pdfLayout, pdfSceneBreaks, pdfCoverPage, pdfPaper, project.scenes, flattened.length]);

  const sampleImageFilename = useMemo(() => {
    const ext = imgFormat;
    if (imgNaming === "scene-panel") return `SC01_P01.${ext}`;
    if (imgNaming === "index-scene-panel") return `001_SC01_P01.${ext}`;
    return `panel_001.${ext}`;
  }, [imgFormat, imgNaming]);

  const handleCancelOrClose = () => {
    if (busy) {
      abortRef.current?.abort();
    } else {
      onClose();
    }
  };

  const handleExport = async () => {
    if (busy) return;
    setBusy(true);
    setProgress(0.02);
    setFeedback(null);
    const controller = new AbortController();
    abortRef.current = controller;

    const safeTitle = sanitizeFilename(project.title, "storyboard");

    try {
      if (tab === "pdf") {
        setStatusText("Preparing storyboard sheets...");
        const bytes = await generateStoryboardPdfBytes(project, {
          layout: pdfLayout,
          paperSize: pdfPaper,
          includeCoverPage: pdfCoverPage,
          scenePageBreaks: pdfSceneBreaks,
          cameraFraming: pdfCameraFraming,
          includeDialogue: pdfDialogue,
          includeAction: pdfAction,
          includeCameraNotes: pdfCameraNotes,
          includeTimecode: pdfTimecode,
          showSafeGuides: pdfSafeGuides,
          watermark: pdfWatermark,
          signal: controller.signal,
          onProgress: (p, msg) => {
            setProgress(p);
            setStatusText(msg);
          },
        });
        const res = await saveExportBytes(bytes, {
          filename: `${safeTitle}_storyboard.pdf`,
          mimeType: "application/pdf",
          description: "Storyboard PDF Document",
          extension: ".pdf",
        });
        if (res.saved) {
          setFeedback({
            kind: "success",
            message: `Saved ${res.filename} (${pdfMeta.totalPages} pages)`,
          });
        }
      } else if (tab === "mp4") {
        setStatusText("Initializing H.264 encoder...");
        const res = await generateAnimaticMp4Bytes(project, {
          resolutionPreset: mp4Res,
          quality: mp4Quality,
          includeAudio: mp4Audio,
          burnInPanelCode: mp4PanelCode,
          burnInTimecode: mp4Timecode,
          burnInDialogue: mp4Dialogue,
          showSafeGuides: mp4SafeGuides,
          signal: controller.signal,
          onProgress: (p, msg) => {
            setProgress(p);
            setStatusText(msg);
          },
        });
        const saveRes = await saveExportBytes(res.bytes, {
          filename: `${safeTitle}_animatic.mp4`,
          mimeType: "video/mp4",
          description: "MP4 Animatic Video",
          extension: ".mp4",
        });
        if (saveRes.saved) {
          const note = res.audioWarning
            ? ` (${res.audioWarning})`
            : res.includedAudio
              ? " with mixed audio"
              : "";
          setFeedback({
            kind: "success",
            message: `Saved ${saveRes.filename} (${res.width}×${res.height} @ ${res.fps}fps${note})`,
          });
        }
      } else {
        setStatusText("Rendering panel images...");
        const res = await generatePanelImagesExport(project, {
          format: imgFormat,
          jpgQuality: imgJpgQuality / 100,
          background: imgBg,
          scope: imgScope,
          selectedPanelIds,
          packaging: imgPackaging,
          scale: imgScale,
          cameraMode: imgCameraMode,
          showCameraOverlay: imgCameraOverlay,
          showSafeGuides: imgSafeGuides,
          burnInPanelCode: imgPanelCode,
          burnInDialogue: imgDialogue,
          namingPattern: imgNaming,
          activePanelId,
          signal: controller.signal,
          onProgress: (p, msg) => {
            setProgress(p);
            setStatusText(msg);
          },
        });
        if (res.isIndividualBatch) {
          setStatusText("Saving individual panel files...");
          const dirRes = await saveExportDirectoryFiles(
            res.files,
            (written, total) => {
              setProgress(0.92 + (written / Math.max(1, total)) * 0.08);
              setStatusText(`Writing file ${written} of ${total}...`);
            }
          );
          if (dirRes.saved) {
            setFeedback({
              kind: "success",
              message: `Saved ${dirRes.count} individual ${imgFormat.toUpperCase()} files to ${dirRes.folderName}`,
            });
          }
        } else {
          const saveRes = await saveExportBytes(res.bytes, {
            filename: res.filename,
            mimeType: res.mimeType,
            description: res.description,
            extension: res.extension,
          });
          if (saveRes.saved) {
            setFeedback({
              kind: "success",
              message: res.isZip
                ? `Saved ${saveRes.filename} (${res.imageCount} ${imgFormat.toUpperCase()} images)`
                : `Saved ${saveRes.filename}`,
            });
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setFeedback({ kind: "error", message: "Export cancelled." });
      } else {
        setFeedback({
          kind: "error",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setStatusText("");
      setProgress(0);
    }
  };

  const primaryCtaLabel =
    tab === "pdf"
      ? "Export PDF"
      : tab === "mp4"
        ? "Export MP4"
        : estimatedImageCount > 1
          ? imgPackaging === "individual"
            ? `Export ${estimatedImageCount} Individual ${imgFormat.toUpperCase()}s`
            : `Export ${estimatedImageCount} ${imgFormat.toUpperCase()}s (.zip)`
          : `Export ${imgFormat.toUpperCase()}`;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="settings-modal export-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Export Storyboard"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="settings-modal-header">
          <div className="settings-header-title">
            <Download size={15} style={{ color: "var(--accent)" }} />
            <span>Export Storyboard</span>
          </div>
          <button
            type="button"
            className="ps-help-btn"
            aria-label="Close Export"
            disabled={busy}
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>

        <div className="settings-modal-body">
          {/* Left Format Navigation */}
          <nav className="settings-nav" aria-label="Export Formats">
            <button
              type="button"
              className={tab === "pdf" ? "is-active" : ""}
              disabled={busy}
              onClick={() => {
                setTab("pdf");
                setFeedback(null);
              }}
            >
              <FileText size={14} />
              <span>Storyboard PDF</span>
            </button>
            <button
              type="button"
              className={tab === "mp4" ? "is-active" : ""}
              disabled={busy}
              onClick={() => {
                setTab("mp4");
                setFeedback(null);
              }}
            >
              <Film size={14} />
              <span>MP4 Video</span>
            </button>
            <button
              type="button"
              className={tab === "images" ? "is-active" : ""}
              disabled={busy}
              onClick={() => {
                setTab("images");
                setFeedback(null);
              }}
            >
              <ImageIcon size={14} />
              <span>PNG / JPG Panels</span>
            </button>
          </nav>

          {/* Right Options Area */}
          <div className="settings-content">
            {/* ---- 1. STORYBOARD PDF ---- */}
            {tab === "pdf" && (
              <div key="pdf" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-title">
                    Industry Storyboard Sheet Layout
                  </div>
                  <div className="export-layout-grid">
                    {PDF_LAYOUTS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        className={`export-layout-card ${pdfLayout === l.id ? "is-active" : ""}`}
                        onClick={() => setPdfLayout(l.id)}
                      >
                        <div className="export-layout-card-head">
                          <strong>{l.title}</strong>
                          <span className="export-layout-badge">{l.orient}</span>
                        </div>
                        <span>{l.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Paper Size</div>
                      <div className="settings-block-sub">
                        Matches standard studio printing packets
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      <button
                        type="button"
                        className={`opt-toggle-btn ${pdfPaper === "letter" ? "is-active" : ""}`}
                        onClick={() => setPdfPaper("letter")}
                      >
                        US Letter
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${pdfPaper === "a4" ? "is-active" : ""}`}
                        onClick={() => setPdfPaper("a4")}
                      >
                        A4
                      </button>
                    </div>
                  </div>

                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Camera Framing</div>
                      <div className="settings-block-sub">
                        Show Start → End boxes or render cropped camera view
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      <button
                        type="button"
                        className={`opt-toggle-btn ${pdfCameraFraming === "overlay" ? "is-active" : ""}`}
                        onClick={() => setPdfCameraFraming("overlay")}
                      >
                        Start → End Boxes
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${pdfCameraFraming === "camera" ? "is-active" : ""}`}
                        onClick={() => setPdfCameraFraming("camera")}
                      >
                        Camera View
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${pdfCameraFraming === "stage" ? "is-active" : ""}`}
                        onClick={() => setPdfCameraFraming("stage")}
                      >
                        Full Artboard
                      </button>
                    </div>
                  </div>
                </div>

                <div className="settings-block">
                  <div className="settings-block-title">
                    Sheet Elements &amp; Notes
                  </div>
                  <div className="export-check-grid">
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfCoverPage}
                        onChange={() => setPdfCoverPage((v) => !v)}
                      />
                      <span>Title / Cover Page</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfSceneBreaks}
                        onChange={() => setPdfSceneBreaks((v) => !v)}
                      />
                      <span>New Page per Scene</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfDialogue}
                        onChange={() => setPdfDialogue((v) => !v)}
                      />
                      <span>Dialogue</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfAction}
                        onChange={() => setPdfAction((v) => !v)}
                      />
                      <span>Action Notes</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfCameraNotes}
                        onChange={() => setPdfCameraNotes((v) => !v)}
                      />
                      <span>Camera Notes</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfTimecode}
                        onChange={() => setPdfTimecode((v) => !v)}
                      />
                      <span>Duration &amp; Timecode</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={pdfSafeGuides}
                        onChange={() => setPdfSafeGuides((v) => !v)}
                      />
                      <span>Safe Frame Guides</span>
                    </label>
                  </div>

                  <div className="meta-field" style={{ marginTop: 4 }}>
                    <label className="field-label">Watermark (optional)</label>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="e.g. CONFIDENTIAL — ROUGH BOARD"
                      value={pdfWatermark}
                      onChange={(e) => setPdfWatermark(e.target.value)}
                    />
                  </div>
                </div>

                <div className="export-summary-bar">
                  <span>
                    {flattened.length} panels · {pdfMeta.totalPages}{" "}
                    {pdfMeta.totalPages === 1 ? "page" : "pages"} ·{" "}
                    {pdfMeta.orient} {pdfMeta.paperLabel}
                  </span>
                </div>
              </div>
            )}

            {/* ---- 2. MP4 VIDEO ---- */}
            {tab === "mp4" && (
              <div key="mp4" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Resolution</div>
                      <div className="settings-block-sub">
                        Output: {mp4Dims.width}×{mp4Dims.height} @ {fps} fps
                        (H.264)
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["native", "Native"],
                          ["1080p", "1080p"],
                          ["720p", "720p"],
                          ["540p", "540p Proxy"],
                        ] as [Mp4ResolutionPreset, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${mp4Res === id ? "is-active" : ""}`}
                          onClick={() => setMp4Res(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Video Quality</div>
                      <div className="settings-block-sub">
                        Animated camera moves render frame-by-frame
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["high", "High (8 Mbps)"],
                          ["standard", "Standard (4.5 Mbps)"],
                          ["draft", "Draft (2 Mbps)"],
                        ] as [Mp4QualityPreset, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${mp4Quality === id ? "is-active" : ""}`}
                          onClick={() => setMp4Quality(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="settings-block">
                  <div className="settings-block-title">
                    Audio &amp; Burn-In Overlays
                  </div>
                  <div className="export-check-grid">
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={mp4Audio}
                        onChange={() => setMp4Audio((v) => !v)}
                      />
                      <span>
                        Mix Audio Tracks ({audioClipCount}{" "}
                        {audioClipCount === 1 ? "clip" : "clips"})
                      </span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={mp4PanelCode}
                        onChange={() => setMp4PanelCode((v) => !v)}
                      />
                      <span>Scene &amp; Panel Stamp</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={mp4Timecode}
                        onChange={() => setMp4Timecode((v) => !v)}
                      />
                      <span>SMPTE Timecode &amp; Frame</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={mp4Dialogue}
                        onChange={() => setMp4Dialogue((v) => !v)}
                      />
                      <span>Dialogue Subtitles</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={mp4SafeGuides}
                        onChange={() => setMp4SafeGuides((v) => !v)}
                      />
                      <span>Safe Frame Guides</span>
                    </label>
                  </div>
                </div>

                <div className="export-summary-bar">
                  <span>
                    {mp4Dims.width}×{mp4Dims.height} · {fps} fps · {totalFrames}{" "}
                    frames ({formatTimecode(totalFrames, fps)})
                  </span>
                </div>
              </div>
            )}

            {/* ---- 3. PNG / JPG PANELS ---- */}
            {tab === "images" && (
              <div key="images" className="settings-stack">
                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Image Format</div>
                      <div className="settings-block-sub">
                        PNG supports lossless alpha; JPG produces smaller files
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgFormat === "png" ? "is-active" : ""}`}
                        onClick={() => setImgFormat("png")}
                      >
                        PNG (.png)
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgFormat === "jpg" ? "is-active" : ""}`}
                        onClick={() => setImgFormat("jpg")}
                      >
                        JPG (.jpg)
                      </button>
                    </div>
                  </div>

                  {imgFormat === "jpg" && (
                    <div className="settings-block-row">
                      <span className="settings-block-title">JPEG Quality</span>
                      <div className="opt-slider">
                        <input
                          type="range"
                          min={60}
                          max={100}
                          value={imgJpgQuality}
                          onChange={(e) =>
                            setImgJpgQuality(Number(e.target.value))
                          }
                        />
                        <span className="opt-num">{imgJpgQuality}%</span>
                      </div>
                    </div>
                  )}

                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Scope</div>
                      <div className="settings-block-sub">
                        {imgScope === "active" && activeEntry
                          ? `Exporting SC ${activeEntry.sceneNumber} · P${activeEntry.panel.name} only`
                          : "Export all panels, one scene, picked panels, or just the active panel"}
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgScope === "all" ? "is-active" : ""}`}
                        onClick={() => setImgScope("all")}
                      >
                        All ({flattened.length})
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgScope === "scene" ? "is-active" : ""}`}
                        onClick={() => setImgScope("scene")}
                      >
                        Scene ({activeScenePanelsCount})
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgScope === "selected" ? "is-active" : ""}`}
                        onClick={() => setImgScope("selected")}
                      >
                        Pick Panels ({selectedPanelIds.length})
                      </button>
                      <button
                        type="button"
                        className={`opt-toggle-btn ${imgScope === "active" ? "is-active" : ""}`}
                        onClick={() => setImgScope("active")}
                      >
                        Active Panel
                      </button>
                    </div>
                  </div>

                  {imgScope === "selected" && (
                    <div className="export-panel-picker">
                      <div className="export-panel-picker-head">
                        <span>
                          Select individual panels ({selectedPanelIds.length} of{" "}
                          {flattened.length})
                        </span>
                        <div className="export-panel-picker-links">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPanelIds(
                                flattened.map((f) => f.panel.id)
                              )
                            }
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPanelIds([])}
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="export-panel-picker-grid">
                        {flattened.map((entry) => {
                          const picked = selectedPanelIds.includes(
                            entry.panel.id
                          );
                          return (
                            <button
                              key={entry.panel.id}
                              type="button"
                              className={`export-panel-chip ${picked ? "is-active" : ""}`}
                              onClick={() => togglePickedPanel(entry.panel.id)}
                            >
                              <span>
                                SC{entry.sceneNumber} · P{entry.panel.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {estimatedImageCount > 1 && (
                    <div className="settings-block-row">
                      <div>
                        <div className="settings-block-title">Output Files</div>
                        <div className="settings-block-sub">
                          Save separate images straight into a folder or pack into a ZIP
                        </div>
                      </div>
                      <div className="settings-pill-row">
                        <button
                          type="button"
                          className={`opt-toggle-btn ${imgPackaging === "individual" ? "is-active" : ""}`}
                          onClick={() => setImgPackaging("individual")}
                        >
                          Individual Files
                        </button>
                        <button
                          type="button"
                          className={`opt-toggle-btn ${imgPackaging === "zip" ? "is-active" : ""}`}
                          onClick={() => setImgPackaging("zip")}
                        >
                          ZIP Archive (.zip)
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">Resolution Scale</div>
                      <div className="settings-block-sub">
                        {Math.round(project.resolution.width * imgScale)}×
                        {Math.round(project.resolution.height * imgScale)} px
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {([0.5, 1, 2] as const).map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          className={`opt-toggle-btn ${imgScale === sc ? "is-active" : ""}`}
                          onClick={() => setImgScale(sc)}
                        >
                          {sc}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-block-row">
                    <span className="settings-block-title">Background</span>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["paper", "Paper"],
                          ["white", "White"],
                          ["black", "Black"],
                          ...(imgFormat === "png"
                            ? ([["transparent", "Transparent"]] as const)
                            : []),
                        ] as [FrameBackground, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${imgBg === id ? "is-active" : ""}`}
                          onClick={() => setImgBg(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-block-row">
                    <span className="settings-block-title">Camera Framing</span>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["camera", "Camera View"],
                          ["stage", "Full Artboard"],
                          ["start-end", "Start + End Frames"],
                        ] as [ImageCameraMode, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${imgCameraMode === id ? "is-active" : ""}`}
                          onClick={() => setImgCameraMode(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="settings-block">
                  <div className="settings-block-row">
                    <div>
                      <div className="settings-block-title">File Naming</div>
                      <div className="settings-block-sub">
                        Example: <code>{sampleImageFilename}</code>
                      </div>
                    </div>
                    <div className="settings-pill-row">
                      {(
                        [
                          ["index-scene-panel", "001_SC01_P01"],
                          ["scene-panel", "SC01_P01"],
                          ["sequence", "panel_001"],
                        ] as [ImageNamingPattern, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          className={`opt-toggle-btn ${imgNaming === id ? "is-active" : ""}`}
                          onClick={() => setImgNaming(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="export-check-grid">
                    {imgCameraMode === "stage" && (
                      <label className="pop-check-row">
                        <input
                          type="checkbox"
                          checked={imgCameraOverlay}
                          onChange={() => setImgCameraOverlay((v) => !v)}
                        />
                        <span>Camera Move Boxes</span>
                      </label>
                    )}
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={imgSafeGuides}
                        onChange={() => setImgSafeGuides((v) => !v)}
                      />
                      <span>Safe Frame Guides</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={imgPanelCode}
                        onChange={() => setImgPanelCode((v) => !v)}
                      />
                      <span>Panel &amp; Scene Stamp</span>
                    </label>
                    <label className="pop-check-row">
                      <input
                        type="checkbox"
                        checked={imgDialogue}
                        onChange={() => setImgDialogue((v) => !v)}
                      />
                      <span>Dialogue Subtitles</span>
                    </label>
                  </div>
                </div>

                <div className="export-summary-bar">
                  <span>
                    {estimatedImageCount}{" "}
                    {estimatedImageCount === 1 ? "image" : "images"} ·{" "}
                    {Math.round(project.resolution.width * imgScale)}×
                    {Math.round(project.resolution.height * imgScale)} ·{" "}
                    {estimatedImageCount > 1
                      ? imgPackaging === "individual"
                        ? `Individual .${imgFormat} files (choose folder)`
                        : `ZIP archive (.zip)`
                      : `Single .${imgFormat} file`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer: Progress / Feedback + Cancel / Export CTA */}
        <div className="export-modal-footer">
          <div className="export-footer-status">
            {busy ? (
              <div className="export-progress-wrap">
                <div className="export-progress-label">
                  <span>{statusText || "Exporting..."}</span>
                  <span>{Math.round(progress * 100)}%</span>
                </div>
                <div className="export-progress-track">
                  <div
                    className="export-progress-fill"
                    style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
                  />
                </div>
              </div>
            ) : feedback ? (
              <div
                className={`export-feedback ${feedback.kind === "error" ? "is-error" : "is-success"}`}
              >
                {feedback.kind === "success" && <CheckCircle2 size={13} />}
                <span>{feedback.message}</span>
              </div>
            ) : (
              <span className="export-footer-hint">
                Ready to export locally
              </span>
            )}
          </div>

          <div className="export-footer-actions">
            <button
              type="button"
              className="tl-btn"
              onClick={handleCancelOrClose}
            >
              {busy ? "Cancel Export" : "Close"}
            </button>
            <button
              type="button"
              className="export-primary-cta"
              disabled={busy || (tab === "images" && estimatedImageCount === 0)}
              onClick={handleExport}
            >
              <Download size={13} />
              <span>{busy ? "Exporting..." : primaryCtaLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
