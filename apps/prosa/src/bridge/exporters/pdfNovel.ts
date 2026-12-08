import { InlineRun, NovelDoc, NovelLayout } from "../../types/luminis";
import { compilePdf, drawLineRuns, drawWatermarkOp, hexToRgbNorm, PdfPageSpec, runsToPlain, wrapRunsCourier } from "./pdfCore";

export function generateNovelPdfBytes(
  doc: NovelDoc,
  layout: NovelLayout,
  includeCoverPage = true,
  watermark?: string
): Uint8Array {
  const isShunn = layout === "shunn";
  const pageW = isShunn ? 612 : 432;
  const pageH = isShunn ? 792 : 648;
  const marginX = isShunn ? 72 : 54;
  const marginY = isShunn ? 72 : 58;
  const fontSize = isShunn ? 12 : 11;
  const lineH = isShunn ? 24 : 15.5;
  const charW = isShunn ? 7.2 : 5.1;
  const maxCols = Math.floor((pageW - marginX * 2) / charW);
  const maxLines = Math.floor((pageH - marginY * 2) / lineH);

  const pages: PdfPageSpec[] = [];
  const title = doc.metadata.title.trim() || "Untitled Manuscript";

  if (includeCoverPage) {
    const ops: string[] = [];
    if (isShunn) {
      if (doc.metadata.author.trim()) {
        drawLineRuns(ops, 72, 72, pageH, 12, 7.2, [{ text: doc.metadata.author.trim() }]);
      }
      const up = title.toUpperCase();
      drawLineRuns(
        ops,
        Math.max(72, (pageW - up.length * 7.2) * 0.5),
        pageH * 0.42,
        pageH,
        12,
        7.2,
        [{ text: up }]
      );
      if (doc.metadata.author.trim()) {
        const by = `by ${doc.metadata.author.trim()}`;
        drawLineRuns(
          ops,
          Math.max(72, (pageW - by.length * 7.2) * 0.5),
          pageH * 0.42 + 24,
          pageH,
          12,
          7.2,
          [{ text: by }]
        );
      }
    } else {
      const style = doc.metadata.cover_style || "typographic";
      const bg = hexToRgbNorm(doc.metadata.cover_bg, [0.98, 0.97, 0.94]);
      const fg = hexToRgbNorm(doc.metadata.cover_text, [0.12, 0.11, 0.10]);
      const accent = hexToRgbNorm(doc.metadata.cover_accent, [0.55, 0.29, 0.12]);

      ops.push(
        `q ${bg[0].toFixed(3)} ${bg[1].toFixed(3)} ${bg[2].toFixed(
          3
        )} rg 0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)} re f Q`
      );
      if (style === "framed") {
        ops.push(
          `q ${accent[0].toFixed(3)} ${accent[1].toFixed(3)} ${accent[2].toFixed(
            3
          )} RG 1.4 w 28 28 ${(pageW - 56).toFixed(2)} ${(pageH - 56).toFixed(
            2
          )} re S Q`
        );
      } else if (style === "band") {
        ops.push(
          `q ${accent[0].toFixed(3)} ${accent[1].toFixed(3)} ${accent[2].toFixed(
            3
          )} rg 0 ${(pageH * 0.48).toFixed(2)} ${pageW.toFixed(2)} ${(
            pageH * 0.28
          ).toFixed(2)} re f Q`
        );
      }

      const txtRgb = style === "band" ? [0.99, 0.98, 0.95] : fg;
      ops.push(
        `q ${txtRgb[0].toFixed(3)} ${txtRgb[1].toFixed(3)} ${txtRgb[2].toFixed(3)} rg`
      );
      const titleY = style === "band" ? pageH * 0.36 : pageH * 0.32;
      drawLineRuns(
        ops,
        Math.max(40, (pageW - title.length * 9.5) * 0.5),
        titleY,
        pageH,
        22,
        9.5,
        [{ text: title, bold: true }]
      );
      if (doc.metadata.subtitle.trim()) {
        const sub = doc.metadata.subtitle.trim();
        drawLineRuns(
          ops,
          Math.max(40, (pageW - sub.length * 6) * 0.5),
          titleY + 28,
          pageH,
          13,
          6,
          [{ text: sub, italic: true }]
        );
      }
      ops.push("Q");

      if (doc.metadata.author.trim()) {
        const auth = doc.metadata.author.trim();
        ops.push(`q ${fg[0].toFixed(3)} ${fg[1].toFixed(3)} ${fg[2].toFixed(3)} rg`);
        drawLineRuns(
          ops,
          Math.max(40, (pageW - auth.length * 6) * 0.5),
          pageH * 0.84,
          pageH,
          13,
          6,
          [{ text: auth }]
        );
        ops.push("Q");
      }
    }
    drawWatermarkOp(ops, watermark, pageW, pageH);
    pages.push({ width: pageW, height: pageH, ops });
  }

  let bodyPageNum = 1;
  let lineIdx = 0;
  let ops: string[] = [];
  let suppressIndent = true;
  let justStartedChapter = false;

  const drawPageChrome = (pOps: string[], pNum: number) => {
    if (isShunn) {
      const surname = (
        doc.metadata.surname ||
        doc.metadata.author.split(/\s+/).pop() ||
        "AUTHOR"
      ).toUpperCase();
      const hdr = `${surname} / ${title.toUpperCase()} / ${pNum}`;
      drawLineRuns(
        pOps,
        Math.max(72, pageW - 72 - hdr.length * 7.2),
        46,
        pageH,
        12,
        7.2,
        [{ text: hdr }]
      );
    } else {
      const numStr = String(pNum);
      drawLineRuns(
        pOps,
        (pageW - numStr.length * 4.5) * 0.5,
        pageH - 30,
        pageH,
        9.5,
        4.5,
        [{ text: numStr }]
      );
    }
  };

  drawPageChrome(ops, bodyPageNum);

  const flushBodyPage = () => {
    drawWatermarkOp(ops, watermark, pageW, pageH);
    pages.push({ width: pageW, height: pageH, ops });
    bodyPageNum += 1;
    lineIdx = 0;
    ops = [];
    drawPageChrome(ops, bodyPageNum);
  };

  for (const b of doc.blocks) {
    if (b.type === "chapter_heading") {
      if (lineIdx > 0) flushBodyPage();
      lineIdx = isShunn ? 4 : 5;
      const chapSize = isShunn ? 12 : 17;
      const cw = isShunn ? 7.2 : 8.2;
      const txt = b.text.trim();
      drawLineRuns(
        ops,
        Math.max(marginX, (pageW - txt.length * cw) * 0.5),
        marginY + lineIdx * lineH,
        pageH,
        chapSize,
        cw,
        [{ text: txt, bold: !isShunn }]
      );
      lineIdx += 2;
      suppressIndent = true;
      justStartedChapter = !isShunn;
    } else if (b.type === "scene_heading") {
      if (lineIdx + 3 > maxLines) flushBodyPage();
      lineIdx += 1;
      drawLineRuns(ops, marginX, marginY + lineIdx * lineH, pageH, fontSize, charW, [
        { text: b.text.trim(), italic: true },
      ]);
      lineIdx += 2;
      suppressIndent = true;
      justStartedChapter = false;
    } else if (b.type === "scene_break") {
      if (lineIdx + 2 > maxLines) flushBodyPage();
      const mark = isShunn ? "#" : "* * *";
      drawLineRuns(
        ops,
        (pageW - mark.length * charW) * 0.5,
        marginY + lineIdx * lineH,
        pageH,
        fontSize,
        charW,
        [{ text: mark }]
      );
      lineIdx += 2;
      suppressIndent = true;
      justStartedChapter = false;
    } else if (b.type === "block_quote") {
      justStartedChapter = false;
      const lines = wrapRunsCourier(b.runs, Math.max(20, maxCols - 8));
      for (const row of lines) {
        if (lineIdx >= maxLines) flushBodyPage();
        drawLineRuns(
          ops,
          marginX + 24,
          marginY + lineIdx * lineH,
          pageH,
          fontSize,
          charW,
          row.map((s) => ({ ...s, italic: true }))
        );
        lineIdx += 1;
      }
      suppressIndent = true;
    } else if (b.type === "boneyard") {
      continue;
    } else {
      const indent = suppressIndent ? 0 : isShunn ? 36 : 18;
      suppressIndent = false;

      if (justStartedChapter && !isShunn) {
        justStartedChapter = false;
        const plain = runsToPlain(b.runs);
        const m = plain.match(/^\s*([A-Za-zÀ-ÖØ-öø-ÿ])/);
        if (m) {
          const letter = m[1];
          const firstIdx = plain.indexOf(letter);
          const remaining: InlineRun[] = [];
          let cut = firstIdx + letter.length;
          for (const r of b.runs) {
            if (r.kind !== "text") continue;
            if (cut >= r.text.length) {
              cut -= r.text.length;
              continue;
            }
            remaining.push({ ...r, text: cut > 0 ? r.text.slice(cut) : r.text });
            cut = 0;
          }
          const dropSize = 34.4;
          const dropIndent = 26;
          const lines = wrapRunsCourier(remaining, Math.max(20, maxCols - 5));
          for (let li = 0; li < lines.length; li++) {
            if (lineIdx >= maxLines) flushBodyPage();
            const yTop = marginY + lineIdx * lineH;
            if (li === 0) {
              drawLineRuns(ops, marginX, yTop + 13.0, pageH, dropSize, 22, [
                { text: letter },
              ]);
            }
            const x = marginX + (li < 2 ? dropIndent : 0);
            drawLineRuns(ops, x, yTop, pageH, fontSize, charW, lines[li]);
            lineIdx += 1;
          }
          continue;
        }
      }
      justStartedChapter = false;

      const lines = wrapRunsCourier(b.runs, maxCols - (indent > 0 ? 4 : 0));
      for (let li = 0; li < lines.length; li++) {
        if (lineIdx >= maxLines) flushBodyPage();
        const x = marginX + (li === 0 ? indent : 0);
        drawLineRuns(
          ops,
          x,
          marginY + lineIdx * lineH,
          pageH,
          fontSize,
          charW,
          lines[li]
        );
        lineIdx += 1;
      }
    }
  }

  drawWatermarkOp(ops, watermark, pageW, pageH);
  pages.push({ width: pageW, height: pageH, ops });
  return compilePdf(pages, isShunn ? "Courier" : "Times");
}
