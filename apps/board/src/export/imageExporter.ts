import { preloadProjectImages } from "../canvas/imageCache";
import { flattenPanels } from "../store/useBoardStore";
import type { BoardProject, FlattenedPanel } from "../types/board";
import {
  canvasToBytes,
  renderExportFrame,
  sanitizeFilename,
  type FrameBackground,
} from "./frameRenderer";
import { buildZipArchive, type ZipEntry } from "./zipStore";

export type ImageExportFormat = "png" | "jpg";
export type ImageExportScope = "all" | "scene" | "selected" | "active";
export type ImageExportPackaging = "individual" | "zip";
export type ImageCameraMode = "stage" | "camera" | "start-end";
export type ImageNamingPattern = "scene-panel" | "index-scene-panel" | "sequence";

export interface ImageExportOptions {
  format: ImageExportFormat;
  jpgQuality: number; // 0.6 .. 1.0
  background: FrameBackground;
  scope: ImageExportScope;
  selectedPanelIds?: string[];
  packaging: ImageExportPackaging;
  scale: 0.5 | 1 | 2;
  cameraMode: ImageCameraMode;
  showCameraOverlay: boolean;
  showSafeGuides: boolean;
  burnInPanelCode: boolean;
  burnInDialogue: boolean;
  namingPattern: ImageNamingPattern;
  activePanelId: string;
  onProgress?: (progress: number, status: string) => void;
  signal?: AbortSignal;
}

export interface RenderedPanelImageFile {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface ImageExportResult {
  bytes: Uint8Array;
  files: RenderedPanelImageFile[];
  filename: string;
  mimeType: string;
  extension: string;
  description: string;
  imageCount: number;
  isZip: boolean;
  isIndividualBatch: boolean;
}

function buildPanelBaseName(
  entry: FlattenedPanel,
  seqIndex: number,
  pattern: ImageNamingPattern,
  suffix = ""
): string {
  const sc = sanitizeFilename(entry.sceneNumber, "01");
  const pn = sanitizeFilename(entry.panel.name, "01");
  const idxPad = String(seqIndex + 1).padStart(3, "0");

  let base: string;
  if (pattern === "scene-panel") {
    base = `SC${sc}_P${pn}`;
  } else if (pattern === "index-scene-panel") {
    base = `${idxPad}_SC${sc}_P${pn}`;
  } else {
    base = `panel_${idxPad}`;
  }
  return suffix ? `${base}_${suffix}` : base;
}

export function resolveImageExportPanels(
  project: BoardProject,
  scope: ImageExportScope,
  activePanelId: string,
  selectedPanelIds: string[] = []
): FlattenedPanel[] {
  const flattened = flattenPanels(project);
  if (flattened.length === 0) return [];
  if (scope === "all") return flattened;
  if (scope === "selected") {
    const selectedSet = new Set(selectedPanelIds);
    return flattened.filter((f) => selectedSet.has(f.panel.id));
  }
  const activeEntry =
    flattened.find((f) => f.panel.id === activePanelId) ?? flattened[0];
  if (scope === "active") return [activeEntry];
  return flattened.filter((f) => f.sceneId === activeEntry.sceneId);
}

/**
 * Exports storyboard panels as PNG or JPG with full background, scale, camera framing,
 * overlay, naming, and packaging (individual files in a folder or ZIP archive) options.
 */
export async function generatePanelImagesExport(
  project: BoardProject,
  options: ImageExportOptions
): Promise<ImageExportResult> {
  const entries = resolveImageExportPanels(
    project,
    options.scope,
    options.activePanelId,
    options.selectedPanelIds
  );
  if (entries.length === 0) {
    throw new Error("Select at least one panel to export.");
  }

  await preloadProjectImages(project);

  const width = Math.max(16, Math.round(project.resolution.width * options.scale));
  const height = Math.max(16, Math.round(project.resolution.height * options.scale));
  const mime: "image/png" | "image/jpeg" =
    options.format === "png" ? "image/png" : "image/jpeg";
  const ext = options.format === "png" ? "png" : "jpg";
  const effectiveBg: FrameBackground =
    options.format === "jpg" && options.background === "transparent"
      ? "white"
      : options.background;

  const jobs: {
    entry: FlattenedPanel;
    localFrame: number;
    suffix: string;
    applyCamera: boolean;
  }[] = [];

  for (const entry of entries) {
    if (
      options.cameraMode === "start-end" &&
      entry.panel.cameraKeyframes.length >= 2
    ) {
      const kfs = [...entry.panel.cameraKeyframes].sort(
        (a, b) => a.frame - b.frame
      );
      jobs.push({
        entry,
        localFrame: kfs[0].frame,
        suffix: "start",
        applyCamera: true,
      });
      jobs.push({
        entry,
        localFrame: kfs[kfs.length - 1].frame,
        suffix: "end",
        applyCamera: true,
      });
    } else {
      jobs.push({
        entry,
        localFrame: 0,
        suffix: "",
        applyCamera:
          options.cameraMode === "camera" || options.cameraMode === "start-end",
      });
    }
  }

  const canvas = document.createElement("canvas");
  const renderedFiles: RenderedPanelImageFile[] = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < jobs.length; i++) {
    if (options.signal?.aborted) {
      throw new DOMException("Export cancelled", "AbortError");
    }
    const job = jobs[i];
    options.onProgress?.(
      (i / jobs.length) * 0.9,
      `Rendering image ${i + 1} of ${jobs.length}...`
    );

    renderExportFrame(canvas, project, job.entry, job.localFrame, {
      width,
      height,
      background: effectiveBg,
      applyCamera: job.applyCamera,
      showCameraOverlay: !job.applyCamera && options.showCameraOverlay,
      showSafeGuides: options.showSafeGuides,
      globalFrame: job.entry.startFrame + job.localFrame,
      burnIn: {
        panelCode: options.burnInPanelCode,
        dialogue: options.burnInDialogue,
      },
    });

    const data = await canvasToBytes(canvas, mime, options.jpgQuality);
    const base = buildPanelBaseName(
      job.entry,
      i,
      options.namingPattern,
      job.suffix
    );
    let uniqueName = `${base}.${ext}`;
    let dup = 2;
    while (usedNames.has(uniqueName)) {
      uniqueName = `${base}_${dup}.${ext}`;
      dup += 1;
    }
    usedNames.add(uniqueName);
    renderedFiles.push({ name: uniqueName, bytes: data, mimeType: mime });
  }

  const safeTitle = sanitizeFilename(project.title, "storyboard");

  // Single image exports directly as .png / .jpg
  if (renderedFiles.length === 1) {
    options.onProgress?.(1, "Done");
    return {
      bytes: renderedFiles[0].bytes,
      files: renderedFiles,
      filename: `${safeTitle}_${renderedFiles[0].name}`,
      mimeType: mime,
      extension: `.${ext}`,
      description: options.format === "png" ? "PNG Image" : "JPEG Image",
      imageCount: 1,
      isZip: false,
      isIndividualBatch: false,
    };
  }

  // Individual files batch (saves each panel separately into a chosen folder)
  if (options.packaging === "individual") {
    options.onProgress?.(0.96, "Ready to write individual panel files...");
    return {
      bytes: new Uint8Array(0),
      files: renderedFiles,
      filename: `${safeTitle}_panels`,
      mimeType: mime,
      extension: `.${ext}`,
      description: options.format === "png" ? "PNG Images" : "JPEG Images",
      imageCount: renderedFiles.length,
      isZip: false,
      isIndividualBatch: true,
    };
  }

  // ZIP archive package
  options.onProgress?.(0.96, "Packaging ZIP archive...");
  const zipEntries: ZipEntry[] = renderedFiles.map((f) => ({
    name: f.name,
    data: f.bytes,
  }));
  const zipBytes = buildZipArchive(zipEntries);
  options.onProgress?.(1, "Done");

  return {
    bytes: zipBytes,
    files: renderedFiles,
    filename: `${safeTitle}_panels_${ext}.zip`,
    mimeType: "application/zip",
    extension: ".zip",
    description: "ZIP Archive (Panel Images)",
    imageCount: renderedFiles.length,
    isZip: true,
    isIndividualBatch: false,
  };
}
