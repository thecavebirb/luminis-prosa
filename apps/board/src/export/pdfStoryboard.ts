import { preloadProjectImages } from "../canvas/imageCache";
import { flattenPanels, formatTimecode, getTotalFrames } from "../store/useBoardStore";
import type { BoardProject, FlattenedPanel } from "../types/board";
import { canvasToBytes, renderExportFrame } from "./frameRenderer";

export type PdfStoryboardLayout =
  | "3-panel-vertical"
  | "2x2-grid"
  | "3x2-grid"
  | "1-panel-full";

export type PdfPaperSize = "letter" | "a4";
export type PdfCameraFraming = "overlay" | "camera" | "stage";

export interface PdfExportOptions {
  layout: PdfStoryboardLayout;
  paperSize: PdfPaperSize;
  includeCoverPage: boolean;
  scenePageBreaks: boolean;
  cameraFraming: PdfCameraFraming;
  includeDialogue: boolean;
  includeAction: boolean;
  includeCameraNotes: boolean;
  includeTimecode: boolean;
  showSafeGuides: boolean;
  watermark: string;
  onProgress?: (progress: number, status: string) => void;
  signal?: AbortSignal;
}

const ENC = new TextEncoder();

function toWinAnsi(text: string): string {
  return text
    .replace(/\u2014/g, "--")
    .replace(/\u2013/g, "-")
    .replace(/\u00B7/g, "|")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function pdfEsc(text: string): string {
  return toWinAnsi(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const clean = toWinAnsi(text).trim();
  if (!clean || maxLines <= 0) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (word.length > maxChars) {
        if (current) {
          lines.push(current);
          current = "";
        }
        let rem = word;
        while (rem.length > maxChars) {
          lines.push(rem.slice(0, maxChars - 1) + "-");
          rem = rem.slice(maxChars - 1);
        }
        current = rem;
        continue;
      }
      const test = current ? `${current} ${word}` : word;
      if (test.length <= maxChars) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  if (lines.length <= maxLines) return lines;
  const sliced = lines.slice(0, maxLines);
  const last = sliced[maxLines - 1];
  sliced[maxLines - 1] =
    last.length > Math.max(3, maxChars - 3)
      ? last.slice(0, Math.max(1, maxChars - 3)).trimEnd() + "..."
      : last + "...";
  return sliced;
}

function truncateText(text: string, maxChars: number): string {
  const clean = toWinAnsi(text).trim();
  if (clean.length <= maxChars) return clean;
  return clean.slice(0, Math.max(1, maxChars - 3)).trimEnd() + "...";
}

interface PdfImageResource {
  name: string; // e.g. "Im0"
  width: number;
  height: number;
  jpegBytes: Uint8Array;
}

interface PdfPageBuilder {
  width: number;
  height: number;
  ops: string[];
  images: PdfImageResource[];
}

function drawRect(
  ops: string[],
  x: number,
  yTop: number,
  w: number,
  h: number,
  pageH: number,
  style: {
    fill?: [number, number, number];
    stroke?: [number, number, number];
    lineWidth?: number;
  }
) {
  const yBottom = pageH - yTop - h;
  ops.push("q");
  if (style.fill) {
    ops.push(
      `${style.fill[0].toFixed(3)} ${style.fill[1].toFixed(3)} ${style.fill[2].toFixed(3)} rg`
    );
  }
  if (style.stroke) {
    ops.push(
      `${style.stroke[0].toFixed(3)} ${style.stroke[1].toFixed(3)} ${style.stroke[2].toFixed(3)} RG`
    );
    ops.push(`${(style.lineWidth ?? 0.6).toFixed(2)} w`);
  }
  ops.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
  if (style.fill && style.stroke) ops.push("B");
  else if (style.fill) ops.push("f");
  else if (style.stroke) ops.push("S");
  ops.push("Q");
}

function drawLine(
  ops: string[],
  x1: number,
  y1Top: number,
  x2: number,
  y2Top: number,
  pageH: number,
  rgb: [number, number, number],
  lineWidth = 0.5
) {
  ops.push(
    `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${lineWidth.toFixed(2)} w ${x1.toFixed(2)} ${(pageH - y1Top).toFixed(2)} m ${x2.toFixed(2)} ${(pageH - y2Top).toFixed(2)} l S Q`
  );
}

function drawText(
  ops: string[],
  text: string,
  x: number,
  yBaselineTop: number,
  pageH: number,
  font: "/F1" | "/F2" | "/F3" | "/F4",
  size: number,
  rgb: [number, number, number]
) {
  if (!text) return;
  const y = pageH - yBaselineTop;
  ops.push(
    `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg BT ${font} ${size.toFixed(1)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEsc(text)}) Tj ET Q`
  );
}

function drawRightText(
  ops: string[],
  text: string,
  xRight: number,
  yBaselineTop: number,
  pageH: number,
  font: "/F1" | "/F2" | "/F3" | "/F4",
  size: number,
  rgb: [number, number, number]
) {
  if (!text) return;
  const charFactor = font === "/F4" ? 0.6 : font === "/F2" ? 0.54 : 0.5;
  const estW = toWinAnsi(text).length * size * charFactor;
  drawText(ops, text, xRight - estW, yBaselineTop, pageH, font, size, rgb);
}

function drawCenterText(
  ops: string[],
  text: string,
  xCenter: number,
  yBaselineTop: number,
  pageH: number,
  font: "/F1" | "/F2" | "/F3" | "/F4",
  size: number,
  rgb: [number, number, number]
) {
  if (!text) return;
  const charFactor = font === "/F4" ? 0.6 : font === "/F2" ? 0.54 : 0.5;
  const estW = toWinAnsi(text).length * size * charFactor;
  drawText(ops, text, xCenter - estW * 0.5, yBaselineTop, pageH, font, size, rgb);
}

function drawImage(
  ops: string[],
  imgName: string,
  x: number,
  yTop: number,
  w: number,
  h: number,
  pageH: number
) {
  const yBottom = pageH - yTop - h;
  ops.push(
    `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${yBottom.toFixed(2)} cm /${imgName} Do Q`
  );
}

function drawWatermark(
  ops: string[],
  watermark: string,
  pageW: number,
  pageH: number
) {
  const txt = watermark.trim();
  if (!txt) return;
  const fontSize = Math.max(28, Math.min(54, pageW * 0.075));
  const estW = toWinAnsi(txt).length * fontSize * 0.55;
  const cx = pageW * 0.5;
  const cy = pageH * 0.5;
  const cos = 0.819;
  const sin = 0.574;
  const dx = -estW * 0.5;
  const dy = -fontSize * 0.3;
  const tx = cx + dx * cos - dy * sin;
  const ty = cy + dx * sin + dy * cos;
  ops.push(
    `q 0.86 0.86 0.86 rg BT /F2 ${fontSize.toFixed(1)} Tf ${cos.toFixed(4)} ${sin.toFixed(4)} ${(-sin).toFixed(4)} ${cos.toFixed(4)} ${tx.toFixed(2)} ${ty.toFixed(2)} Tm (${pdfEsc(txt)}) Tj ET Q`
  );
}

function compileBinaryPdf(pages: PdfPageBuilder[]): Uint8Array {
  // Objects:
  // 1: Catalog
  // 2: Pages
  // 3..6: Base14 fonts (Helvetica, Helvetica-Bold, Helvetica-Oblique, Courier-Bold)
  // 7..: Image XObjects (deduplicated per page list), followed by Page & Content pairs
  const fontNames = [
    "Helvetica",
    "Helvetica-Bold",
    "Helvetica-Oblique",
    "Courier-Bold",
  ];

  const allImages: { id: number; res: PdfImageResource }[] = [];
  const imageIdMap = new Map<PdfImageResource, number>();
  let nextId = 7;

  for (const page of pages) {
    for (const img of page.images) {
      if (!imageIdMap.has(img)) {
        imageIdMap.set(img, nextId);
        allImages.push({ id: nextId, res: img });
        nextId += 1;
      }
    }
  }

  const pageObjIds: number[] = [];
  const contentObjIds: number[] = [];
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(nextId++);
    contentObjIds.push(nextId++);
  }

  // Build each numbered object as Uint8Array[]
  const objChunksById = new Map<number, Uint8Array[]>();

  objChunksById.set(1, [
    ENC.encode("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"),
  ]);
  objChunksById.set(2, [
    ENC.encode(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`
    ),
  ]);

  fontNames.forEach((baseFont, idx) => {
    const id = 3 + idx;
    objChunksById.set(id, [
      ENC.encode(
        `${id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${baseFont} /Encoding /WinAnsiEncoding >>\nendobj\n`
      ),
    ]);
  });

  for (const item of allImages) {
    const header = ENC.encode(
      `${item.id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${item.res.width} /Height ${item.res.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${item.res.jpegBytes.length} >>\nstream\n`
    );
    const footer = ENC.encode("\nendstream\nendobj\n");
    objChunksById.set(item.id, [header, item.res.jpegBytes, footer]);
  }

  pages.forEach((page, idx) => {
    const pageId = pageObjIds[idx];
    const contentId = contentObjIds[idx];
    const streamBytes = ENC.encode(page.ops.join("\n") + "\n");

    const xobjEntries = page.images
      .map((img) => `/${img.name} ${imageIdMap.get(img)!} 0 R`)
      .join(" ");
    const xobjDict = xobjEntries ? ` /XObject << ${xobjEntries} >>` : "";

    objChunksById.set(pageId, [
      ENC.encode(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width.toFixed(2)} ${page.height.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >>${xobjDict} >> /Contents ${contentId} 0 R >>\nendobj\n`
      ),
    ]);
    objChunksById.set(contentId, [
      ENC.encode(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`),
      streamBytes,
      ENC.encode("endstream\nendobj\n"),
    ]);
  });

  const totalObjs = nextId - 1;
  const outputChunks: Uint8Array[] = [];
  const pdfHeader = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
  ]);
  outputChunks.push(pdfHeader);
  let byteOffset = pdfHeader.length;

  const offsets: number[] = [0];
  for (let id = 1; id <= totalObjs; id++) {
    offsets.push(byteOffset);
    const parts = objChunksById.get(id)!;
    for (const part of parts) {
      outputChunks.push(part);
      byteOffset += part.length;
    }
  }

  const xrefStart = byteOffset;
  let xref = `xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= totalObjs; id++) {
    xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  const xrefBytes = ENC.encode(xref);
  outputChunks.push(xrefBytes);
  byteOffset += xrefBytes.length;

  const finalBytes = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const chunk of outputChunks) {
    finalBytes.set(chunk, cursor);
    cursor += chunk.length;
  }
  return finalBytes;
}

function getPageDimensions(
  paperSize: PdfPaperSize,
  landscape: boolean
): { width: number; height: number } {
  const baseW = paperSize === "a4" ? 595.28 : 612;
  const baseH = paperSize === "a4" ? 841.89 : 792;
  return landscape
    ? { width: baseH, height: baseW }
    : { width: baseW, height: baseH };
}

function fitRectInside(
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  aspect: number
): { x: number; y: number; w: number; h: number } {
  let w = boxW;
  let h = w / aspect;
  if (h > boxH) {
    h = boxH;
    w = h * aspect;
  }
  return {
    x: boxX + (boxW - w) * 0.5,
    y: boxY + (boxH - h) * 0.5,
    w,
    h,
  };
}

function buildCameraSummary(entry: FlattenedPanel): string {
  const notes = entry.panel.cameraNotes.trim();
  const kfs = entry.panel.cameraKeyframes;
  if (notes && kfs.length >= 2) {
    return `${notes} (${kfs.length} KF)`;
  }
  if (notes) return notes;
  if (kfs.length >= 2) {
    const startZ = Math.round(kfs[0].zoom * 100);
    const endZ = Math.round(kfs[kfs.length - 1].zoom * 100);
    return `Animated Camera: ${startZ}% -> ${endZ}% (${kfs.length} KF)`;
  }
  if (kfs.length === 1) {
    return `Static Camera Hold (${Math.round(kfs[0].zoom * 100)}%)`;
  }
  return "";
}

/**
 * Generates an industry-standard storyboard PDF binary using Base14 Helvetica/Courier
 * typography and embedded JPEG XObjects.
 */
export async function generateStoryboardPdfBytes(
  project: BoardProject,
  options: PdfExportOptions
): Promise<Uint8Array> {
  await preloadProjectImages(project);
  const flattened = flattenPanels(project);
  const totalFrames = getTotalFrames(project);
  const fps = Math.max(1, project.fps);
  const landscape = options.layout !== "3-panel-vertical";
  const { width: pageW, height: pageH } = getPageDimensions(
    options.paperSize,
    landscape
  );
  const aspect =
    project.resolution.width / Math.max(1, project.resolution.height);
  const dateLabel = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Render crisp panel JPEG bitmaps once
  const renderW = options.layout === "1-panel-full" ? 1280 : 880;
  const renderH = Math.max(200, Math.round(renderW / aspect));
  const scratchCanvas = document.createElement("canvas");
  const panelImages = new Map<string, PdfImageResource>();

  for (let i = 0; i < flattened.length; i++) {
    if (options.signal?.aborted) {
      throw new DOMException("Export cancelled", "AbortError");
    }
    const entry = flattened[i];
    options.onProgress?.(
      (i / Math.max(1, flattened.length)) * 0.85,
      `Rendering panel ${i + 1} of ${flattened.length}...`
    );

    renderExportFrame(scratchCanvas, project, entry, 0, {
      width: renderW,
      height: renderH,
      background: "paper",
      applyCamera: options.cameraFraming === "camera",
      showCameraOverlay: options.cameraFraming === "overlay",
      showSafeGuides: options.showSafeGuides,
    });

    const jpegBytes = await canvasToBytes(scratchCanvas, "image/jpeg", 0.9);
    panelImages.set(entry.panel.id, {
      name: `Im${i}`,
      width: renderW,
      height: renderH,
      jpegBytes,
    });
  }

  options.onProgress?.(0.9, "Paginating storyboard sheets...");

  const pages: PdfPageBuilder[] = [];

  // Palette constants for crisp print output
  const INK: [number, number, number] = [0.11, 0.11, 0.12];
  const MUTED: [number, number, number] = [0.42, 0.41, 0.39];
  const RULE: [number, number, number] = [0.78, 0.77, 0.75];
  const BORDER: [number, number, number] = [0.22, 0.22, 0.24];
  const HEADER_FILL: [number, number, number] = [0.95, 0.945, 0.93];
  const SUBTLE_FILL: [number, number, number] = [0.98, 0.978, 0.97];

  // ---- Optional Title / Cover Page ----
  if (options.includeCoverPage) {
    const ops: string[] = [];
    drawWatermark(ops, options.watermark, pageW, pageH);

    // Subtle production frame border
    drawRect(ops, 36, 36, pageW - 72, pageH - 72, pageH, {
      stroke: RULE,
      lineWidth: 0.75,
    });

    drawCenterText(
      ops,
      "STORYBOARD PRODUCTION PACKET",
      pageW * 0.5,
      pageH * 0.27,
      pageH,
      "/F4",
      9.5,
      MUTED
    );

    const titleLines = wrapText(project.title || "Untitled Storyboard", 34, 3);
    titleLines.forEach((line, idx) => {
      drawCenterText(
        ops,
        line,
        pageW * 0.5,
        pageH * 0.34 + idx * 30,
        pageH,
        "/F2",
        24,
        INK
      );
    });

    const ruleY = pageH * 0.34 + titleLines.length * 30 + 10;
    drawLine(ops, pageW * 0.28, ruleY, pageW * 0.72, ruleY, pageH, BORDER, 1);

    const specsLine = `${project.scenes.length} Scenes   |   ${flattened.length} Panels   |   ${formatTimecode(totalFrames, fps)} (${(totalFrames / fps).toFixed(1)}s)`;
    drawCenterText(ops, specsLine, pageW * 0.5, ruleY + 26, pageH, "/F4", 10, INK);

    const techLine = `${project.resolution.width}x${project.resolution.height}   |   ${fps} fps   |   ${dateLabel}`;
    drawCenterText(
      ops,
      techLine,
      pageW * 0.5,
      ruleY + 44,
      pageH,
      "/F1",
      9.5,
      MUTED
    );

    // Compact Scene Index table on Cover Page
    const tableY = ruleY + 78;
    const tableW = Math.min(440, pageW - 140);
    const tableX = (pageW - tableW) * 0.5;
    drawText(ops, "SCENE BREAKDOWN", tableX, tableY, pageH, "/F2", 8.5, MUTED);
    drawLine(ops, tableX, tableY + 5, tableX + tableW, tableY + 5, pageH, RULE, 0.6);

    const maxSceneRows = landscape ? 8 : 14;
    const visibleScenes = project.scenes.slice(0, maxSceneRows);
    visibleScenes.forEach((sc, idx) => {
      const rowY = tableY + 20 + idx * 17;
      const scFrames = sc.panels.reduce((a, p) => a + p.durationFrames, 0);
      drawText(ops, `SC ${sc.number}`, tableX, rowY, pageH, "/F4", 8.5, INK);
      drawText(
        ops,
        truncateText(sc.heading || "Untitled Scene", 42),
        tableX + 46,
        rowY,
        pageH,
        "/F1",
        8.5,
        INK
      );
      drawRightText(
        ops,
        `${sc.panels.length}p  |  ${(scFrames / fps).toFixed(1)}s`,
        tableX + tableW,
        rowY,
        pageH,
        "/F4",
        8,
        MUTED
      );
    });
    if (project.scenes.length > maxSceneRows) {
      drawText(
        ops,
        `+ ${project.scenes.length - maxSceneRows} more scenes`,
        tableX,
        tableY + 22 + maxSceneRows * 17,
        pageH,
        "/F3",
        8,
        MUTED
      );
    }

    drawCenterText(
      ops,
      "Generated by Luminis Board",
      pageW * 0.5,
      pageH - 52,
      pageH,
      "/F1",
      8,
      MUTED
    );

    pages.push({ width: pageW, height: pageH, ops, images: [] });
  }

  // ---- Group flattened panels into pages ----
  const perPage =
    options.layout === "3-panel-vertical"
      ? 3
      : options.layout === "2x2-grid"
        ? 4
        : options.layout === "3x2-grid"
          ? 6
          : 1;

  const panelGroups: FlattenedPanel[][] = [];
  if (options.scenePageBreaks) {
    let currentSceneId: string | null = null;
    let bucket: FlattenedPanel[] = [];
    for (const entry of flattened) {
      if (
        (currentSceneId !== null && entry.sceneId !== currentSceneId) ||
        bucket.length >= perPage
      ) {
        if (bucket.length > 0) panelGroups.push(bucket);
        bucket = [];
      }
      currentSceneId = entry.sceneId;
      bucket.push(entry);
    }
    if (bucket.length > 0) panelGroups.push(bucket);
  } else {
    for (let i = 0; i < flattened.length; i += perPage) {
      panelGroups.push(flattened.slice(i, i + perPage));
    }
  }

  const totalContentPages = panelGroups.length;
  const totalPages = pages.length + totalContentPages;

  // ---- Render each Storyboard Sheet Page ----
  panelGroups.forEach((group, groupIdx) => {
    const ops: string[] = [];
    const pageImages: PdfImageResource[] = [];
    const pageNum = pages.length + 1;

    drawWatermark(ops, options.watermark, pageW, pageH);

    // Running Studio Header
    const marginX = 34;
    const headerTop = 26;
    const headerRuleY = 44;
    const footerRuleY = pageH - 32;

    drawText(
      ops,
      truncateText(project.title || "Untitled Storyboard", 38),
      marginX,
      headerTop + 8,
      pageH,
      "/F2",
      9.5,
      INK
    );

    const firstScene = group[0];
    const lastScene = group[group.length - 1];
    const sceneLabel =
      firstScene.sceneId === lastScene.sceneId
        ? `SC ${firstScene.sceneNumber} - ${truncateText(firstScene.sceneHeading, 36)}`
        : `SC ${firstScene.sceneNumber} - SC ${lastScene.sceneNumber}`;
    drawCenterText(
      ops,
      sceneLabel,
      pageW * 0.5,
      headerTop + 8,
      pageH,
      "/F1",
      8.5,
      MUTED
    );

    drawRightText(
      ops,
      `${dateLabel}  |  ${fps}fps`,
      pageW - marginX,
      headerTop + 8,
      pageH,
      "/F4",
      8,
      MUTED
    );
    drawLine(ops, marginX, headerRuleY, pageW - marginX, headerRuleY, pageH, RULE, 0.75);

    // Running Footer
    drawLine(ops, marginX, footerRuleY, pageW - marginX, footerRuleY, pageH, RULE, 0.6);
    drawText(
      ops,
      `LUMINIS BOARD   |   TRT ${formatTimecode(totalFrames, fps)}`,
      marginX,
      pageH - 18,
      pageH,
      "/F4",
      7.5,
      MUTED
    );
    drawRightText(
      ops,
      `Page ${pageNum} of ${totalPages}`,
      pageW - marginX,
      pageH - 18,
      pageH,
      "/F4",
      8,
      INK
    );

    const contentX = marginX;
    const contentY = headerRuleY + 12;
    const contentW = pageW - marginX * 2;
    const contentH = footerRuleY - contentY - 10;

    // ---- LAYOUT 1: 3 Panels Vertical (Classic Animation / Film Handout) ----
    if (options.layout === "3-panel-vertical") {
      const gapY = 12;
      const rowH = (contentH - gapY * 2) / 3;

      group.forEach((entry, rowIdx) => {
        const rx = contentX;
        const ry = contentY + rowIdx * (rowH + gapY);
        const barH = 19;

        drawRect(ops, rx, ry, contentW, rowH, pageH, {
          stroke: RULE,
          lineWidth: 0.75,
        });
        drawRect(ops, rx, ry, contentW, barH, pageH, {
          fill: HEADER_FILL,
          stroke: RULE,
          lineWidth: 0.5,
        });

        drawText(
          ops,
          `SC ${entry.sceneNumber}  |  P${entry.panel.name}  (#${entry.index + 1})`,
          rx + 8,
          ry + 13,
          pageH,
          "/F4",
          8.5,
          INK
        );

        drawCenterText(
          ops,
          truncateText(entry.sceneHeading, 34),
          rx + contentW * 0.52,
          ry + 13,
          pageH,
          "/F1",
          7.8,
          MUTED
        );

        if (options.includeTimecode) {
          const durSec = (entry.panel.durationFrames / fps).toFixed(1);
          drawRightText(
            ops,
            `${entry.panel.durationFrames}f (${durSec}s)  |  ${formatTimecode(entry.startFrame, fps)}`,
            rx + contentW - 8,
            ry + 13,
            pageH,
            "/F4",
            7.8,
            MUTED
          );
        }

        const bodyY = ry + barH;
        const bodyH = rowH - barH;
        const artColW = contentW * 0.53;
        const notesX = rx + artColW;
        const notesW = contentW - artColW;

        // Subtle divider between Art & Notes
        drawLine(ops, notesX, bodyY, notesX, ry + rowH, pageH, RULE, 0.6);

        // Panel Image fitted inside left pane
        const imgRes = panelImages.get(entry.panel.id)!;
        pageImages.push(imgRes);
        const pad = 8;
        const fitted = fitRectInside(
          rx + pad,
          bodyY + pad,
          artColW - pad * 2,
          bodyH - pad * 2,
          aspect
        );
        drawImage(ops, imgRes.name, fitted.x, fitted.y, fitted.w, fitted.h, pageH);
        drawRect(ops, fitted.x, fitted.y, fitted.w, fitted.h, pageH, {
          stroke: BORDER,
          lineWidth: 0.8,
        });

        // Structured Notes Stack in right pane
        const sections: { label: string; text: string; italic?: boolean }[] = [];
        if (options.includeDialogue) {
          sections.push({
            label: "DIALOGUE",
            text: entry.panel.dialogue.trim() || "--",
            italic: true,
          });
        }
        if (options.includeAction) {
          sections.push({
            label: "ACTION",
            text: entry.panel.actionNotes.trim() || "--",
          });
        }
        if (options.includeCameraNotes) {
          sections.push({
            label: "CAMERA",
            text: buildCameraSummary(entry) || "--",
          });
        }

        if (sections.length > 0) {
          const secH = bodyH / sections.length;
          const maxChars = Math.max(24, Math.floor((notesW - 18) / 4.4));
          sections.forEach((sec, sIdx) => {
            const sy = bodyY + sIdx * secH;
            if (sIdx > 0) {
              drawLine(ops, notesX, sy, rx + contentW, sy, pageH, RULE, 0.45);
            }
            drawText(ops, sec.label, notesX + 9, sy + 12, pageH, "/F2", 7, MUTED);
            const availLines = Math.max(1, Math.floor((secH - 18) / 10.5));
            const lines = wrapText(sec.text, maxChars, availLines);
            lines.forEach((line, lIdx) => {
              drawText(
                ops,
                line,
                notesX + 9,
                sy + 23 + lIdx * 10.5,
                pageH,
                sec.italic ? "/F3" : "/F1",
                8.3,
                sec.text === "--" ? MUTED : INK
              );
            });
          });
        }
      });
    } else if (options.layout === "1-panel-full") {
      // ---- LAYOUT 2: 1 Panel Full Page (Pitch / Review Deck) ----
      const entry = group[0];
      const barH = 22;
      drawRect(ops, contentX, contentY, contentW, contentH, pageH, {
        stroke: RULE,
        lineWidth: 0.8,
      });
      drawRect(ops, contentX, contentY, contentW, barH, pageH, {
        fill: HEADER_FILL,
        stroke: RULE,
        lineWidth: 0.5,
      });

      drawText(
        ops,
        `SC ${entry.sceneNumber}  |  PANEL ${entry.panel.name}  (#${entry.index + 1})`,
        contentX + 10,
        contentY + 14.5,
        pageH,
        "/F4",
        9.5,
        INK
      );
      if (options.includeTimecode) {
        drawRightText(
          ops,
          `${entry.panel.durationFrames}f (${(entry.panel.durationFrames / fps).toFixed(1)}s)   |   TC ${formatTimecode(entry.startFrame, fps)}`,
          contentX + contentW - 10,
          contentY + 14.5,
          pageH,
          "/F4",
          9,
          MUTED
        );
      }

      const notesH = 104;
      const artAreaY = contentY + barH + 10;
      const artAreaH = contentH - barH - notesH - 20;
      const imgRes = panelImages.get(entry.panel.id)!;
      pageImages.push(imgRes);
      const fitted = fitRectInside(
        contentX + 14,
        artAreaY,
        contentW - 28,
        artAreaH,
        aspect
      );
      drawImage(ops, imgRes.name, fitted.x, fitted.y, fitted.w, fitted.h, pageH);
      drawRect(ops, fitted.x, fitted.y, fitted.w, fitted.h, pageH, {
        stroke: BORDER,
        lineWidth: 1,
      });

      // Bottom 3-column Notes bar
      const notesY = contentY + contentH - notesH;
      drawRect(ops, contentX, notesY, contentW, notesH, pageH, {
        fill: SUBTLE_FILL,
        stroke: RULE,
        lineWidth: 0.5,
      });

      const cols: { label: string; text: string; italic?: boolean }[] = [];
      if (options.includeAction) {
        cols.push({
          label: "ACTION",
          text: entry.panel.actionNotes.trim() || "--",
        });
      }
      if (options.includeDialogue) {
        cols.push({
          label: "DIALOGUE",
          text: entry.panel.dialogue.trim() || "--",
          italic: true,
        });
      }
      if (options.includeCameraNotes) {
        cols.push({
          label: "CAMERA",
          text: buildCameraSummary(entry) || "--",
        });
      }

      if (cols.length > 0) {
        const colW = contentW / cols.length;
        const maxChars = Math.max(24, Math.floor((colW - 20) / 4.7));
        cols.forEach((col, cIdx) => {
          const cx = contentX + cIdx * colW;
          if (cIdx > 0) {
            drawLine(ops, cx, notesY, cx, notesY + notesH, pageH, RULE, 0.5);
          }
          drawText(ops, col.label, cx + 10, notesY + 15, pageH, "/F2", 7.5, MUTED);
          const lines = wrapText(col.text, maxChars, 6);
          lines.forEach((line, lIdx) => {
            drawText(
              ops,
              line,
              cx + 10,
              notesY + 28 + lIdx * 11.5,
              pageH,
              col.italic ? "/F3" : "/F1",
              9,
              col.text === "--" ? MUTED : INK
            );
          });
        });
      }
    } else {
      // ---- LAYOUT 3 & 4: 2x2 Grid (4/page) & 3x2 Grid (6/page) Landscape ----
      const cols = options.layout === "2x2-grid" ? 2 : 3;
      const rows = 2;
      const gapX = 12;
      const gapY = 12;
      const cellW = (contentW - gapX * (cols - 1)) / cols;
      const cellH = (contentH - gapY * (rows - 1)) / rows;
      const barH = 16;

      group.forEach((entry, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = contentX + col * (cellW + gapX);
        const cy = contentY + row * (cellH + gapY);

        drawRect(ops, cx, cy, cellW, cellH, pageH, {
          stroke: RULE,
          lineWidth: 0.7,
        });
        drawRect(ops, cx, cy, cellW, barH, pageH, {
          fill: HEADER_FILL,
          stroke: RULE,
          lineWidth: 0.45,
        });

        drawText(
          ops,
          `SC ${entry.sceneNumber} | P${entry.panel.name}`,
          cx + 6,
          cy + 11,
          pageH,
          "/F4",
          7.8,
          INK
        );

        if (options.includeTimecode) {
          drawRightText(
            ops,
            `${entry.panel.durationFrames}f (${(entry.panel.durationFrames / fps).toFixed(1)}s)`,
            cx + cellW - 6,
            cy + 11,
            pageH,
            "/F4",
            7.4,
            MUTED
          );
        }

        const hasAnyNotes =
          options.includeAction ||
          options.includeDialogue ||
          options.includeCameraNotes;
        const notesAreaH = hasAnyNotes
          ? options.layout === "2x2-grid"
            ? 68
            : 58
          : 0;
        const pad = 6;
        const artBoxH = cellH - barH - notesAreaH - pad * 2;

        const imgRes = panelImages.get(entry.panel.id)!;
        pageImages.push(imgRes);
        const fitted = fitRectInside(
          cx + pad,
          cy + barH + pad,
          cellW - pad * 2,
          Math.max(40, artBoxH),
          aspect
        );
        drawImage(ops, imgRes.name, fitted.x, fitted.y, fitted.w, fitted.h, pageH);
        drawRect(ops, fitted.x, fitted.y, fitted.w, fitted.h, pageH, {
          stroke: BORDER,
          lineWidth: 0.75,
        });

        if (hasAnyNotes) {
          const ny = cy + cellH - notesAreaH;
          drawLine(ops, cx, ny, cx + cellW, ny, pageH, RULE, 0.5);
          const maxChars = Math.max(22, Math.floor((cellW - 14) / 4.2));
          let cursorY = ny + 11;
          const maxBottom = cy + cellH - 4;

          const noteLines: { text: string; italic?: boolean; muted?: boolean }[] = [];
          if (options.includeDialogue && entry.panel.dialogue.trim()) {
            wrapText(`"${entry.panel.dialogue.trim()}"`, maxChars, 2).forEach(
              (l) => noteLines.push({ text: l, italic: true })
            );
          }
          if (options.includeAction && entry.panel.actionNotes.trim()) {
            wrapText(entry.panel.actionNotes.trim(), maxChars, 2).forEach((l) =>
              noteLines.push({ text: l })
            );
          }
          if (options.includeCameraNotes) {
            const camSum = buildCameraSummary(entry);
            if (camSum) {
              wrapText(`CAM: ${camSum}`, maxChars, 1).forEach((l) =>
                noteLines.push({ text: l, muted: true })
              );
            }
          }

          for (const line of noteLines) {
            if (cursorY > maxBottom) break;
            drawText(
              ops,
              line.text,
              cx + 7,
              cursorY,
              pageH,
              line.italic ? "/F3" : "/F1",
              7.6,
              line.muted ? MUTED : INK
            );
            cursorY += 9.5;
          }
        }
      });
    }

    pages.push({
      width: pageW,
      height: pageH,
      ops,
      images: pageImages,
    });
    void groupIdx;
  });

  options.onProgress?.(0.97, "Compiling PDF binary...");
  const pdfBytes = compileBinaryPdf(pages);
  options.onProgress?.(1, "Done");
  return pdfBytes;
}
