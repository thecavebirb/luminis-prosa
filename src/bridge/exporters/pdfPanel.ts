import {
  buildPanelCoverTitle,
  buildPanelRunningHeader,
  countPanelScriptStats,
  formatPanelContainerHeading,
  formatPorterCharacterCue,
} from "../../editor/panel/formatters";
import { PanelScriptDoc, PaperSize } from "../../types/luminis";
import {
  compilePdf,
  drawWatermarkOp,
  fontRef,
  pdfEsc,
  PdfPageSpec,
} from "./pdfCore";

function wrapPlainCourier(
  text: string,
  firstCols: number,
  contCols: number
): string[] {
  const out: string[] = [];
  let isFirst = true;
  for (const rawPara of text.split("\n")) {
    const trimmed = rawPara.trim();
    if (!trimmed) {
      if (!isFirst) out.push("");
      isFirst = false;
      continue;
    }
    let cur = "";
    for (const word of trimmed.split(/\s+/)) {
      const limit = Math.max(8, isFirst ? firstCols : contCols);
      const cand = cur ? `${cur} ${word}` : word;
      if (cand.length <= limit) {
        cur = cand;
      } else if (!cur) {
        let rest = word;
        while (rest.length > limit) {
          out.push(rest.slice(0, limit));
          isFirst = false;
          rest = rest.slice(limit);
        }
        cur = rest;
      } else {
        out.push(cur);
        isFirst = false;
        cur = word;
      }
    }
    if (cur) {
      out.push(cur);
      isFirst = false;
    }
  }
  return out.length ? out : [""];
}

export function generatePanelPdfBytes(
  doc: PanelScriptDoc,
  paperSize: PaperSize,
  includeTitlePage = true,
  pageBreakPerComicPage = true,
  watermark?: string
): Uint8Array {
  const pageW = paperSize === "a4" ? 595.28 : 612;
  const pageH = paperSize === "a4" ? 841.89 : 792;
  const marginL = 68;
  const marginR = 68;
  const marginTop = 72;
  const marginBottom = 62;
  const contentW = pageW - marginL - marginR;
  const maxY = pageH - marginBottom;

  const bodySize = 11;
  const charW = bodySize * 0.6;
  const lineH = 15;
  const fullCols = Math.floor(contentW / charW);

  const isWebtoon = doc.format === "webtoon";
  const runningHeader = buildPanelRunningHeader(doc);
  const coverTitle = buildPanelCoverTitle(doc, "|");

  const drawTextColored = (
    ops: string[],
    x: number,
    yTop: number,
    size: number,
    text: string,
    rgb: [number, number, number],
    bold = false,
    italic = false
  ) => {
    if (!text) return;
    const f = fontRef(bold, italic);
    const y = pageH - yTop;
    ops.push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(
        3
      )} rg BT ${f} ${size.toFixed(1)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(
        2
      )} Tm (${pdfEsc(text)}) Tj ET Q`
    );
  };

  const drawHLine = (
    ops: string[],
    x1: number,
    yTop: number,
    x2: number,
    w: number,
    rgb: [number, number, number]
  ) => {
    const y = pageH - yTop;
    ops.push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${w.toFixed(
        2
      )} w ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S Q`
    );
  };

  const ink: [number, number, number] = [0.08, 0.08, 0.09];
  const muted: [number, number, number] = [0.41, 0.41, 0.43];
  const ruleLight: [number, number, number] = [0.8, 0.8, 0.78];

  const pages: PdfPageSpec[] = [];

  if (includeTitlePage) {
    const ops: string[] = [];
    drawWatermarkOp(ops, watermark, pageW, pageH);
    const titleCols = Math.floor((pageW - 144) / (18 * 0.6));
    const titleLines = wrapPlainCourier(coverTitle, titleCols, titleCols);
    let y = pageH * 0.34;
    for (const tl of titleLines) {
      const tw = tl.length * 18 * 0.6;
      drawTextColored(ops, Math.max(72, (pageW - tw) * 0.5), y, 18, tl, ink, true, false);
      y += 24;
    }

    const formatSub = isWebtoon
      ? "WEBTOON | VERTICAL SCROLL SCRIPT"
      : "PRINT COMIC | FULL SCRIPT";
    const subW = formatSub.length * 11 * 0.6;
    y += 4;
    drawTextColored(ops, (pageW - subW) * 0.5, y, 11, formatSub, muted, false, true);
    y += 18;
    drawHLine(ops, pageW * 0.5 - 70, y, pageW * 0.5 + 70, 0.8, [0.75, 0.74, 0.71]);

    if (doc.author.trim()) {
      y += 28;
      const by = "Written by";
      drawTextColored(ops, (pageW - by.length * 11 * 0.6) * 0.5, y, 11, by, muted);
      y += 18;
      const author = doc.author.trim();
      const aw = author.length * 12.5 * 0.6;
      drawTextColored(ops, Math.max(72, (pageW - aw) * 0.5), y, 12.5, author, ink, true, false);
    }

    const st = countPanelScriptStats(doc);
    const stats = [
      `${isWebtoon ? "Episodes" : "Comic Pages"}: ${st.containers}`,
      `Total Panels: ${st.panels}`,
      `Balloons / Captions: ${st.balloons} | SFX: ${st.sfx}`,
      `Script Words: ${st.words}`,
    ];
    let sy = pageH - 72 - stats.length * 14;
    for (const s of stats) {
      drawTextColored(ops, 72, sy, 10, s, muted);
      sy += 14;
    }

    pages.push({ width: pageW, height: pageH, ops });
  }

  let scriptPageNum = 1;
  let curOps: string[] = [];
  let curY = marginTop;

  const drawPageChrome = (ops: string[], pNum: number) => {
    drawWatermarkOp(ops, watermark, pageW, pageH);
    drawTextColored(ops, marginL, 38, 9.5, runningHeader, muted);
    const pLabel = String(pNum);
    const pw = pLabel.length * 9.5 * 0.6;
    drawTextColored(ops, pageW - marginR - pw, 38, 9.5, pLabel, muted);
  };

  drawPageChrome(curOps, scriptPageNum);

  const flushPage = () => {
    pages.push({ width: pageW, height: pageH, ops: curOps });
    scriptPageNum += 1;
    curOps = [];
    drawPageChrome(curOps, scriptPageNum);
    curY = marginTop;
  };

  const displayTitle =
    doc.title.trim() ||
    (isWebtoon ? "Untitled Webtoon Script" : "Untitled Comic Book Script");
  const titleLineCols = Math.floor(contentW / (15 * 0.6));
  for (const tl of wrapPlainCourier(displayTitle, titleLineCols, titleLineCols)) {
    drawTextColored(curOps, marginL, curY, 15, tl, ink, true, false);
    curY += 20;
  }
  curY += 12;

  const breakPerContainer = pageBreakPerComicPage && !isWebtoon;
  let continuousPanel = 0;

  for (let cIdx = 0; cIdx < doc.containers.length; cIdx++) {
    const c = doc.containers[cIdx];
    if (cIdx > 0 && curY > marginTop) {
      if (breakPerContainer || curY + 84 > maxY) {
        flushPage();
      } else {
        curY += 16;
      }
    }

    const headingText = formatPanelContainerHeading(doc, c, cIdx);
    drawTextColored(curOps, marginL, curY, 13.5, headingText, ink, true, false);
    const hw = headingText.length * 13.5 * 0.6;
    drawHLine(curOps, marginL, curY + 2.2, marginL + hw, 1.0, ink);
    curY += 24;

    if (c.hook?.trim()) {
      const hookLines = wrapPlainCourier(`HOOK: ${c.hook.trim()}`, fullCols, fullCols);
      for (const hl of hookLines) {
        if (curY + lineH > maxY) flushPage();
        drawTextColored(curOps, marginL, curY, 10.5, hl, muted, false, true);
        curY += 14;
      }
      curY += 8;
    }

    for (let pIdx = 0; pIdx < c.panels.length; pIdx++) {
      const p = c.panels[pIdx];
      continuousPanel += 1;
      const pNum = isWebtoon ? String(continuousPanel).padStart(2, "0") : String(pIdx + 1);
      const panelLabel = `Panel ${pNum}. `;
      const labelCols = panelLabel.length;
      const visualLines = p.visual.trim()
        ? wrapPlainCourier(p.visual.trim(), Math.max(16, fullCols - labelCols), fullCols)
        : [""];

      const minNeeded = Math.min(2, visualLines.length) * lineH;
      if (curY + minNeeded > maxY && curY > marginTop) {
        flushPage();
      }

      drawTextColored(curOps, marginL, curY, bodySize, panelLabel, ink, true, false);
      drawTextColored(
        curOps,
        marginL + labelCols * charW,
        curY,
        bodySize,
        visualLines[0] || "",
        ink
      );
      curY += lineH;

      for (let vi = 1; vi < visualLines.length; vi++) {
        if (curY + lineH > maxY) flushPage();
        drawTextColored(curOps, marginL, curY, bodySize, visualLines[vi], ink);
        curY += lineH;
      }
      curY += 12;

      for (const l of p.lines) {
        const cueLine =
          l.kind === "dialogue"
            ? formatPorterCharacterCue(l.character)
            : l.kind === "caption"
            ? "CAPTION:"
            : "SFX:";
        const bodyText = l.kind === "sfx" ? l.text.trim().toUpperCase() : l.text.trim();
        const wrapped = bodyText ? wrapPlainCourier(bodyText, fullCols, fullCols) : [];
        const needed = wrapped.length > 0 ? lineH * 2 : lineH;
        if (curY + needed > maxY && curY > marginTop) flushPage();

        drawTextColored(curOps, marginL, curY, bodySize, cueLine, ink);
        curY += lineH;

        for (const wl of wrapped) {
          if (curY + lineH > maxY) flushPage();
          drawTextColored(curOps, marginL, curY, bodySize, wl, ink);
          curY += lineH;
        }
        curY += 12;
      }

      if (p.scrollGapAfter?.trim()) {
        if (curY + 22 > maxY) flushPage();
        const badge = `[ ${p.scrollGapAfter.trim().toUpperCase()} ]`;
        const bw = badge.length * 9.5 * 0.6;
        const cx = marginL + (contentW - bw) * 0.5;
        const gy = curY + 4;
        drawHLine(curOps, marginL + 24, gy - 3, cx - 8, 0.5, ruleLight);
        drawTextColored(curOps, cx, gy, 9.5, badge, muted, true, false);
        drawHLine(curOps, cx + bw + 8, gy - 3, pageW - marginR - 24, 0.5, ruleLight);
        curY += 22;
      }
    }
  }

  pages.push({ width: pageW, height: pageH, ops: curOps });
  return compilePdf(pages, "Courier");
}
