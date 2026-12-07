import {
  DualColumnBlock,
  InlineRun,
  NovelDoc,
  NovelLayout,
  PanelScriptDoc,
  PaperSize,
  ScreenplayDoc,
} from "../types/luminis";

// ================= PDF 1.4 BUILDER (Base14 Courier & Times) =================

const ENC = new TextEncoder();

function toWinAnsiSafe(s: string): string {
  return s
    .replace(/\u2014/g, "--")
    .replace(/\u2013/g, "-")
    .replace(/\u00B7/g, "|")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function pdfEsc(s: string): string {
  const clean = toWinAnsiSafe(s);
  return clean
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function hexToRgbNorm(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return fallback;
}

function drawWatermarkOp(
  ops: string[],
  watermark: string | undefined,
  pageW: number,
  pageH: number
) {
  const txt = (watermark || "").trim();
  if (!txt) return;
  const fontSize = Math.max(28, Math.min(54, pageW * 0.085));
  const estW = txt.length * fontSize * 0.58;
  const cx = pageW * 0.5;
  const cy = pageH * 0.5;
  const cos = 0.788;
  const sin = 0.6156;
  const dx = -estW * 0.5;
  const dy = -fontSize * 0.3;
  const tx = cx + dx * cos - dy * sin;
  const ty = cy + dx * sin + dy * cos;
  ops.push(
    `q 0.84 0.84 0.84 rg BT /F2 ${fontSize.toFixed(1)} Tf ${cos.toFixed(4)} ${sin.toFixed(
      4
    )} ${(-sin).toFixed(4)} ${cos.toFixed(4)} ${tx.toFixed(2)} ${ty.toFixed(
      2
    )} Tm (${pdfEsc(txt)}) Tj ET Q`
  );
}

interface PdfPageSpec {
  width: number;
  height: number;
  ops: string[];
}

function compilePdf(
  pages: PdfPageSpec[],
  fontFamily: "Courier" | "Times"
): Uint8Array {
  const fontNames =
    fontFamily === "Courier"
      ? ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"]
      : ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"];

  const objects: string[] = [];
  const firstPageObj = 7;
  const pageKids: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    pageKids.push(`${firstPageObj + i * 2} 0 R`);
  }

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageKids.join(" ")}] /Count ${pages.length} >>\nendobj\n`
  );
  for (let f = 0; f < 4; f++) {
    const id = 3 + f;
    objects.push(
      `${id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${fontNames[f]} /Encoding /WinAnsiEncoding >>\nendobj\n`
    );
  }

  for (let i = 0; i < pages.length; i++) {
    const pageId = firstPageObj + i * 2;
    const contentId = pageId + 1;
    const p = pages[i];
    const streamStr = p.ops.join("\n") + "\n";
    const streamLen = ENC.encode(streamStr).length;

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.width.toFixed(
        2
      )} ${p.height.toFixed(
        2
      )}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamStr}endstream\nendobj\n`
    );
  }

  const chunks: Uint8Array[] = [];
  const header = ENC.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  chunks.push(header);
  let byteOffset = header.length;

  const offsets: number[] = [0];
  for (const objStr of objects) {
    offsets.push(byteOffset);
    const bytes = ENC.encode(objStr);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }

  const xrefStart = byteOffset;
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  const trailerBytes = ENC.encode(xref);
  chunks.push(trailerBytes);
  byteOffset += trailerBytes.length;

  const out = new Uint8Array(byteOffset);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function fontRef(bold?: boolean, italic?: boolean): string {
  if (bold && italic) return "/F4";
  if (bold) return "/F2";
  if (italic) return "/F3";
  return "/F1";
}

function runsToPlain(runs: InlineRun[]): string {
  return runs
    .filter((r): r is Extract<InlineRun, { kind: "text" }> => r.kind === "text")
    .map((r) => r.text)
    .join("");
}

function drawLineRuns(
  ops: string[],
  x: number,
  yTopDown: number,
  pageH: number,
  fontSize: number,
  charW: number,
  runs: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[]
) {
  const y = pageH - yTopDown;
  let cx = x;
  for (const r of runs) {
    if (!r.text) continue;
    const f = fontRef(r.bold, r.italic);
    ops.push(
      `BT ${f} ${fontSize.toFixed(1)} Tf 1 0 0 1 ${cx.toFixed(2)} ${y.toFixed(
        2
      )} Tm (${pdfEsc(r.text)}) Tj ET`
    );
    const w = r.text.length * charW;
    if (r.underline) {
      ops.push(
        `0.65 w ${cx.toFixed(2)} ${(y - 1.8).toFixed(2)} m ${(cx + w).toFixed(
          2
        )} ${(y - 1.8).toFixed(2)} l S`
      );
    }
    cx += w;
  }
}

function wrapRunsCourier(
  runs: InlineRun[],
  maxCols: number,
  upper = false
): { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[][] {
  type Ch = { ch: string; b: boolean; i: boolean; u: boolean };
  const flat: Ch[] = [];
  for (const r of runs) {
    if (r.kind !== "text") continue;
    for (const ch of r.text) {
      flat.push({
        ch: upper ? ch.toUpperCase() : ch,
        b: Boolean(r.bold),
        i: Boolean(r.italic),
        u: Boolean(r.underline),
      });
    }
  }
  if (flat.length === 0) return [[{ text: "" }]];

  const toSpans = (arr: Ch[]) => {
    const out: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[] =
      [];
    for (const c of arr) {
      const last = out[out.length - 1];
      if (
        last &&
        Boolean(last.bold) === c.b &&
        Boolean(last.italic) === c.i &&
        Boolean(last.underline) === c.u
      ) {
        last.text += c.ch;
      } else {
        out.push({ text: c.ch, bold: c.b, italic: c.i, underline: c.u });
      }
    }
    return out.length ? out : [{ text: "" }];
  };

  const lines: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[][] =
    [];
  let cur: Ch[] = [];
  const flushHard = (hard: Ch[]) => {
    if (hard.length === 0) {
      lines.push([{ text: "" }]);
      return;
    }
    let start = 0;
    while (start < hard.length) {
      if (hard.length - start <= maxCols) {
        lines.push(toSpans(hard.slice(start)));
        break;
      }
      let end = start + maxCols;
      let brk = -1;
      for (let k = end; k > start; k--) {
        if (/\s/.test(hard[k - 1].ch)) {
          brk = k;
          break;
        }
      }
      const sliceEnd = brk > start ? brk : end;
      let trimEnd = sliceEnd;
      while (trimEnd > start && /\s/.test(hard[trimEnd - 1].ch)) trimEnd--;
      lines.push(toSpans(hard.slice(start, trimEnd)));
      start = sliceEnd;
      while (start < hard.length && /\s/.test(hard[start].ch)) start++;
    }
  };

  for (const c of flat) {
    if (c.ch === "\n") {
      flushHard(cur);
      cur = [];
    } else {
      cur.push(c);
    }
  }
  flushHard(cur);
  return lines;
}

export function generateScreenplayPdfBytes(
  doc: ScreenplayDoc,
  paperSize: PaperSize,
  showSceneNumbers: boolean,
  autoContd: boolean,
  showMoreContd = true,
  includeTitlePage = true,
  watermark?: string
): Uint8Array {
  const pageW = paperSize === "a4" ? 595.28 : 612;
  const pageH = paperSize === "a4" ? 841.89 : 792;
  const maxLines = paperSize === "a4" ? 58 : 54;
  const charW = 7.2;
  const fontSize = 12;
  const lineH = 12;
  const topMargin = 72;

  const pages: PdfPageSpec[] = [];

  if (includeTitlePage && doc.title_page.length > 0) {
    const ops: string[] = [];
    const find = (keys: string[]) =>
      doc.title_page.find((e) => keys.includes(e.key.trim().toLowerCase()))?.values ?? [];
    const titles = find(["title"]);
    const credits = find(["credit"]);
    const authors = find(["author", "authors"]);
    const sources = find(["source"]);
    const contacts = find(["contact"]);
    const drafts = [...find(["draft date", "date"]), ...find(["copyright"])];

    let y = pageH * 0.36;
    for (const t of titles) {
      const up = t.toUpperCase();
      const x = Math.max(72, (pageW - up.length * charW) * 0.5);
      drawLineRuns(ops, x, y, pageH, fontSize, charW, [{ text: up, bold: true }]);
      y += 14.4;
    }
    if (credits.length) {
      y += 20;
      for (const c of credits) {
        const x = Math.max(72, (pageW - c.length * charW) * 0.5);
        drawLineRuns(ops, x, y, pageH, fontSize, charW, [{ text: c }]);
        y += 14.4;
      }
    }
    if (authors.length) {
      y += 8;
      for (const a of authors) {
        const x = Math.max(72, (pageW - a.length * charW) * 0.5);
        drawLineRuns(ops, x, y, pageH, fontSize, charW, [{ text: a }]);
        y += 14.4;
      }
    }
    if (sources.length) {
      y += 16;
      for (const s of sources) {
        const x = Math.max(72, (pageW - s.length * charW) * 0.5);
        drawLineRuns(ops, x, y, pageH, fontSize, charW, [{ text: s }]);
        y += 14.4;
      }
    }

    let cY = pageH - 72 - Math.max(1, contacts.length) * 14.4;
    for (const c of contacts) {
      drawLineRuns(ops, 108, cY, pageH, fontSize, charW, [{ text: c }]);
      cY += 14.4;
    }
    let dY = pageH - 72 - Math.max(1, drafts.length) * 14.4;
    for (const d of drafts) {
      const x = Math.max(320, pageW - 72 - d.length * charW);
      drawLineRuns(ops, x, dY, pageH, fontSize, charW, [{ text: d }]);
      dY += 14.4;
    }
    drawWatermarkOp(ops, watermark, pageW, pageH);
    pages.push({ width: pageW, height: pageH, ops });
  }

  let scriptPageNum = 1;
  let lineIdx = 0;
  let ops: string[] = [];

  const flushScriptPage = () => {
    drawWatermarkOp(ops, watermark, pageW, pageH);
    pages.push({ width: pageW, height: pageH, ops });
    scriptPageNum += 1;
    lineIdx = 0;
    ops = [];
    const label = `${scriptPageNum}.`;
    drawLineRuns(
      ops,
      pageW - 72 - label.length * charW,
      46,
      pageH,
      fontSize,
      charW,
      [{ text: label }]
    );
  };

  let lastSpeaker: string | null = null;
  let intervened = false;

  for (let i = 0; i < doc.blocks.length; i++) {
    const b = doc.blocks[i];
    if (b.type === "section" || b.type === "synopsis" || b.type === "boneyard") {
      continue;
    }
    if (b.type === "page_break") {
      if (lineIdx > 0) flushScriptPage();
      continue;
    }

    if (b.type === "dual_dialogue") {
      lastSpeaker = null;
      intervened = false;
      const buildCol = (col: DualColumnBlock[]) => {
        const rows: {
          kind: "character" | "parenthetical" | "dialogue";
          spans: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[];
        }[] = [];
        for (const cb of col) {
          if (cb.type === "character") {
            const label = cb.extension
              ? `${cb.name.toUpperCase()} (${cb.extension.toUpperCase()})`
              : cb.name.toUpperCase();
            for (const sp of wrapRunsCourier([{ kind: "text", text: label }], 20)) {
              rows.push({ kind: "character", spans: sp });
            }
          } else if (cb.type === "parenthetical") {
            for (const sp of wrapRunsCourier(cb.runs, 20)) {
              rows.push({ kind: "parenthetical", spans: sp });
            }
          } else {
            for (const sp of wrapRunsCourier(cb.runs, 25)) {
              rows.push({ kind: "dialogue", spans: sp });
            }
          }
        }
        return rows;
      };
      const leftRows = buildCol(b.left);
      const rightRows = buildCol(b.right);
      const h = Math.max(leftRows.length, rightRows.length);
      const sb = lineIdx > 0 ? 1 : 0;
      if (lineIdx > 0 && lineIdx + sb + h > maxLines) flushScriptPage();
      else lineIdx += sb;

      for (let r = 0; r < h; r++) {
        const y = topMargin + 10 + lineIdx * lineH;
        const lr = leftRows[r];
        if (lr) {
          const x = lr.kind === "character" ? 156 : lr.kind === "parenthetical" ? 134 : 108;
          drawLineRuns(ops, x, y, pageH, fontSize, charW, lr.spans);
        }
        const rr = rightRows[r];
        if (rr) {
          const x = rr.kind === "character" ? 380 : rr.kind === "parenthetical" ? 358 : 332;
          drawLineRuns(ops, x, y, pageH, fontSize, charW, rr.spans);
        }
        lineIdx += 1;
      }
      continue;
    }

    let x = 108;
    let cols = 60;
    let sb = lineIdx > 0 ? 1 : 0;
    let wrapped: { text: string; bold?: boolean; italic?: boolean; underline?: boolean }[][];
    let sceneNum: string | null = null;
    let rightAlign = false;
    let centerAlign = false;
    let keepExtra = 0;

    if (b.type === "scene_heading") {
      lastSpeaker = null;
      intervened = false;
      sb = lineIdx > 0 ? 2 : 0;
      keepExtra = 2;
      sceneNum = b.scene_number ?? null;
      wrapped = wrapRunsCourier(b.runs, 60, true).map((row) =>
        row.map((sp) => ({ ...sp, bold: true }))
      );
    } else if (b.type === "action") {
      if (lastSpeaker) intervened = true;
      wrapped = wrapRunsCourier(b.runs, 60);
    } else if (b.type === "character") {
      const canon = b.name.trim().toUpperCase();
      const addContd =
        autoContd && !b.extension && intervened && lastSpeaker === canon;
      const label = b.extension
        ? `${canon} (${b.extension.toUpperCase()})`
        : addContd
        ? `${canon} (CONT'D)`
        : canon;
      lastSpeaker = canon;
      intervened = false;
      x = 266;
      cols = 38;
      keepExtra = 2;
      wrapped = wrapRunsCourier([{ kind: "text", text: label }], cols);
    } else if (b.type === "parenthetical") {
      x = 223;
      cols = 25;
      sb = 0;
      keepExtra = 1;
      wrapped = wrapRunsCourier(b.runs, cols);
    } else if (b.type === "dialogue" || b.type === "lyric") {
      x = 180;
      cols = 35;
      sb = 0;
      wrapped = wrapRunsCourier(b.runs, cols);
    } else if (b.type === "transition") {
      if (lastSpeaker) intervened = true;
      rightAlign = true;
      wrapped = wrapRunsCourier(b.runs, 20, true);
    } else {
      centerAlign = true;
      wrapped = wrapRunsCourier(b.runs, 58);
    }

    if (lineIdx > 0 && lineIdx + sb + wrapped.length + keepExtra > maxLines) {
      const isSpeechMid =
        showMoreContd &&
        (b.type === "dialogue" || b.type === "parenthetical") &&
        lastSpeaker;
      if (isSpeechMid) {
        const yMore = topMargin + 10 + Math.min(lineIdx, maxLines - 1) * lineH;
        drawLineRuns(ops, 295, yMore, pageH, fontSize, charW, [{ text: "(MORE)" }]);
      }
      flushScriptPage();
      if (isSpeechMid && lastSpeaker) {
        const yContd = topMargin + 10;
        drawLineRuns(ops, 266, yContd, pageH, fontSize, charW, [
          { text: `${lastSpeaker} (CONT'D)` },
        ]);
        lineIdx += 1;
      }
    } else {
      lineIdx += sb;
    }

    for (let li = 0; li < wrapped.length; li++) {
      if (lineIdx >= maxLines) flushScriptPage();
      const row = wrapped[li];
      const textLen = row.reduce((acc, s) => acc + s.text.length, 0);
      const drawX = rightAlign
        ? Math.max(360, pageW - 72 - textLen * charW)
        : centerAlign
        ? Math.max(108, (pageW - textLen * charW) * 0.5)
        : x;
      const y = topMargin + 10 + lineIdx * lineH;

      if (showSceneNumbers && sceneNum && li === 0) {
        drawLineRuns(ops, 64, y, pageH, fontSize, charW, [
          { text: sceneNum, bold: true },
        ]);
        drawLineRuns(
          ops,
          Math.max(520, pageW - 44 - sceneNum.length * charW),
          y,
          pageH,
          fontSize,
          charW,
          [{ text: sceneNum, bold: true }]
        );
      }

      drawLineRuns(ops, drawX, y, pageH, fontSize, charW, row);
      lineIdx += 1;
    }
  }

  drawWatermarkOp(ops, watermark, pageW, pageH);
  pages.push({ width: pageW, height: pageH, ops });
  return compilePdf(pages, "Courier");
}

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

function formatPorterCueBrowser(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "CHARACTER:";
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx >= 0) {
    const sp = trimmed.slice(0, colonIdx).trim().toUpperCase();
    const rest = trimmed.slice(colonIdx + 1).trim();
    return rest ? `${sp}: ${rest}` : `${sp}:`;
  }
  const parenIdx = trimmed.indexOf("(");
  if (parenIdx > 0) {
    const sp = trimmed.slice(0, parenIdx).trim().toUpperCase();
    const paren = trimmed.slice(parenIdx).trim();
    return `${sp}: ${paren}`;
  }
  return `${trimmed.toUpperCase()}:`;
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
  const rawTitle = (doc.title || "TITLE").trim().toUpperCase();
  const issueVal = (doc.issue_or_episode || "").trim();
  const issuePart = issueVal
    ? isWebtoon
      ? `EP. ${issueVal}`
      : `#${issueVal}`
    : isWebtoon
    ? "WEBTOON"
    : "ISSUE #1";
  const authorPart = (doc.author || "WRITER").trim().toUpperCase();
  const runningHeader = `${rawTitle} / ${issuePart} / ${authorPart}`;
  const coverTitle = issueVal
    ? isWebtoon
      ? `${rawTitle} | EP. ${issueVal}`
      : `${rawTitle} #${issueVal}`
    : rawTitle;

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

    let panelCount = 0;
    let balloonCount = 0;
    let sfxCount = 0;
    let wordCount = 0;
    for (const c of doc.containers) {
      panelCount += c.panels.length;
      for (const p of c.panels) {
        if (p.visual.trim()) wordCount += p.visual.trim().split(/\s+/).length;
        for (const l of p.lines) {
          if (l.text.trim()) wordCount += l.text.trim().split(/\s+/).length;
          if (l.kind === "sfx") sfxCount += 1;
          else balloonCount += 1;
        }
      }
    }
    const stats = [
      `${isWebtoon ? "Episodes" : "Comic Pages"}: ${doc.containers.length}`,
      `Total Panels: ${panelCount}`,
      `Balloons / Captions: ${balloonCount} | SFX: ${sfxCount}`,
      `Script Words: ${wordCount}`,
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

  // Top-of-page-1 bold script title line (Kenny Porter layout)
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

    let headingText: string;
    if (isWebtoon) {
      headingText = (c.title.trim() || `EPISODE ${cIdx + 1}`).toUpperCase();
    } else {
      const up = c.title.trim().toUpperCase();
      if (!up) headingText = `PAGE ${cIdx + 1}`;
      else if (up.startsWith("PAGE ")) {
        const paren = up.indexOf("(");
        headingText = paren >= 0 ? up.slice(0, paren).trim() : up;
      } else {
        headingText = `PAGE ${cIdx + 1} ${up}`;
      }
    }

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
            ? formatPorterCueBrowser(l.character)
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

// ================= FDX XML GENERATOR =================

function xmlEsc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function runsToFdxText(runs: InlineRun[], upper = false): string {
  let out = "";
  for (const r of runs) {
    if (r.kind === "note") {
      out += `      <ScriptNote><Paragraph><Text>${xmlEsc(r.text)}</Text></Paragraph></ScriptNote>\n`;
      continue;
    }
    if (!r.text) continue;
    const styles: string[] = [];
    if (r.bold) styles.push("Bold");
    if (r.italic) styles.push("Italic");
    if (r.underline) styles.push("Underline");
    const attr = styles.length ? ` Style="${styles.join("+")}"` : "";
    const txt = upper ? r.text.toUpperCase() : r.text;
    out += `      <Text${attr}>${xmlEsc(txt)}</Text>\n`;
  }
  return out || "      <Text></Text>\n";
}

export function generateFdxXml(doc: ScreenplayDoc): string {
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="5">',
    "  <Content>",
  ];
  for (const b of doc.blocks) {
    if (b.type === "section" || b.type === "synopsis" || b.type === "boneyard") continue;
    if (b.type === "page_break") {
      out.push('    <Paragraph StartsNewPage="Yes" Type="Action"><Text></Text></Paragraph>');
    } else if (b.type === "scene_heading") {
      const numAttr = b.scene_number ? ` Number="${xmlEsc(b.scene_number)}"` : "";
      out.push(`    <Paragraph Type="Scene Heading"${numAttr}>`);
      if (numAttr) out.push(`      <SceneProperties${numAttr}/>`);
      out.push(runsToFdxText(b.runs, true).trimEnd());
      out.push("    </Paragraph>");
    } else if (b.type === "character") {
      const label = b.extension
        ? `${b.name.toUpperCase()} (${b.extension.toUpperCase()})`
        : b.name.toUpperCase();
      out.push('    <Paragraph Type="Character">');
      out.push(`      <Text>${xmlEsc(label)}</Text>`);
      out.push("    </Paragraph>");
    } else if (b.type === "dual_dialogue") {
      out.push("    <Paragraph><DualDialogue>");
      for (const col of [b.left, b.right]) {
        for (const cb of col) {
          if (cb.type === "character") {
            const label = cb.extension
              ? `${cb.name.toUpperCase()} (${cb.extension.toUpperCase()})`
              : cb.name.toUpperCase();
            out.push(`      <Paragraph Type="Character"><Text>${xmlEsc(label)}</Text></Paragraph>`);
          } else {
            const ptype = cb.type === "parenthetical" ? "Parenthetical" : "Dialogue";
            out.push(`      <Paragraph Type="${ptype}">${runsToFdxText(cb.runs).trim()}</Paragraph>`);
          }
        }
      }
      out.push("    </DualDialogue></Paragraph>");
    } else {
      const map: Record<string, string> = {
        action: "Action",
        parenthetical: "Parenthetical",
        dialogue: "Dialogue",
        transition: "Transition",
        centered: "Action",
        lyric: "Lyrics",
      };
      const align = b.type === "centered" ? ' Alignment="Center"' : "";
      out.push(`    <Paragraph${align} Type="${map[b.type] || "Action"}">`);
      out.push(runsToFdxText(b.runs, b.type === "transition").trimEnd());
      out.push("    </Paragraph>");
    }
  }
  out.push("  </Content>", "</FinalDraft>");
  return out.join("\n");
}

// ================= CRC-32 + STORE ZIP BUILDER (EPUB & DOCX) =================

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: { name: string; content: string | Uint8Array }[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = ENC.encode(e.name);
    const data = typeof e.content === "string" ? ENC.encode(e.content) : e.content;
    const crc = crc32(data);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + data.length;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of localParts) {
    out.set(part, p);
    p += part.length;
  }
  for (const part of centralParts) {
    out.set(part, p);
    p += part.length;
  }
  out.set(eocd, p);
  return out;
}

function decodeDataUrlImage(dataUrl: string | undefined): {
  bytes: Uint8Array;
  filename: string;
  mime: string;
} | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const idx = dataUrl.indexOf(";base64,");
  if (idx < 0) return null;
  const header = dataUrl.slice(5, idx).toLowerCase();
  const b64 = dataUrl.slice(idx + 8);
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

  if (header.includes("png")) return { bytes, filename: "cover.png", mime: "image/png" };
  if (header.includes("jpeg") || header.includes("jpg"))
    return { bytes, filename: "cover.jpg", mime: "image/jpeg" };
  if (header.includes("webp")) return { bytes, filename: "cover.webp", mime: "image/webp" };
  return null;
}

export function generateNovelEpubBytes(doc: NovelDoc): Uint8Array {
  const title = doc.metadata.title.trim() || "Untitled Novel";
  const author = doc.metadata.author.trim() || "Anonymous";
  const coverImg = decodeDataUrlImage(doc.metadata.cover_image);

  const entries: { name: string; content: string | Uint8Array }[] = [
    { name: "mimetype", content: "application/epub+zip" },
    {
      name: "META-INF/container.xml",
      content: `<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    },
    {
      name: "OEBPS/styles.css",
      content: `body { font-family: Georgia, serif; line-height: 1.55; margin: 1.2em; } .cover { text-align: center; padding: 2em 1em; } .cover img { max-width: 80%; max-height: 400px; margin: 1em auto; display: block; } h1 { text-align: center; } h1 + p.first::first-letter { float: left; font-size: 3.5em; line-height: 0.76; font-weight: normal; margin: -0.06em 0.085em 0 0; padding: 0; } p { text-indent: 1.4em; margin: 0; } p.first { text-indent: 0; } p.sb { text-align: center; text-indent: 0; margin: 1.4em 0; }`,
    },
  ];

  if (coverImg) {
    entries.push({ name: `OEBPS/${coverImg.filename}`, content: coverImg.bytes });
  }

  const coverBg = doc.metadata.cover_bg || "#faf7f0";
  const coverFg = doc.metadata.cover_text || "#1e1c1a";
  const coverImgTag = coverImg ? `<img src="${coverImg.filename}" alt="Cover"/>` : "";
  entries.push({
    name: "OEBPS/title.xhtml",
    content: `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${xmlEsc(
      title
    )}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head><body><div class="cover" style="background:${xmlEsc(
      coverBg
    )};color:${xmlEsc(coverFg)}"><h1>${xmlEsc(title)}</h1>${
      doc.metadata.subtitle
        ? `<p class="first"><em>${xmlEsc(doc.metadata.subtitle)}</em></p>`
        : ""
    }${coverImgTag}<p class="first">${xmlEsc(author)}</p></div></body></html>`,
  });

  let epubFirst = true;
  const bodyHtml = doc.blocks
    .map((b) => {
      if (b.type === "chapter_heading") {
        epubFirst = true;
        return `<h1>${xmlEsc(b.text)}</h1>`;
      }
      if (b.type === "scene_heading") {
        epubFirst = true;
        return `<h2>${xmlEsc(b.text)}</h2>`;
      }
      if (b.type === "boneyard") {
        return "";
      }
      if (b.type === "scene_break") {
        epubFirst = true;
        return `<p class="sb">* * *</p>`;
      }
      if (b.type === "block_quote") {
        epubFirst = true;
        return `<blockquote><p class="first">${xmlEsc(runsToPlain(b.runs))}</p></blockquote>`;
      }
      const cls = epubFirst ? ' class="first"' : "";
      epubFirst = false;
      return `<p${cls}>${xmlEsc(runsToPlain(b.runs))}</p>`;
    })
    .join("\n");

  entries.push({
    name: "OEBPS/chapter-001.xhtml",
    content: `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${xmlEsc(
      title
    )}</title><link rel="stylesheet" type="text/css" href="styles.css"/></head><body>${bodyHtml}</body></html>`,
  });
  entries.push({
    name: "OEBPS/nav.xhtml",
    content: `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>TOC</title></head><body><nav epub:type="toc" id="toc"><ol><li><a href="title.xhtml">Cover</a></li><li><a href="chapter-001.xhtml">${xmlEsc(
      title
    )}</a></li></ol></nav></body></html>`,
  });
  const coverManifest = coverImg
    ? `<item id="cover-image" href="${coverImg.filename}" media-type="${coverImg.mime}" properties="cover-image"/>`
    : "";
  entries.push({
    name: "OEBPS/content.opf",
    content: `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:luminis:book</dc:identifier><dc:title>${xmlEsc(
      title
    )}</dc:title><dc:creator>${xmlEsc(
      author
    )}</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="styles.css" media-type="text/css"/><item id="tp" href="title.xhtml" media-type="application/xhtml+xml"/>${coverManifest}<item id="c1" href="chapter-001.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="tp"/><itemref idref="c1"/></spine></package>`,
  });

  return buildZipStore(entries);
}

export function generateDocxBytes(
  kind: "screenplay" | "novel",
  doc: ScreenplayDoc | NovelDoc,
  paperSize: PaperSize
): Uint8Array {
  const paras: string[] = [];
  if (kind === "screenplay") {
    const sp = doc as ScreenplayDoc;
    for (const b of sp.blocks) {
      if (b.type === "section" || b.type === "synopsis" || b.type === "boneyard") continue;
      if (b.type === "page_break") {
        paras.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        continue;
      }
      const txt =
        b.type === "character"
          ? `${b.name}${b.extension ? ` (${b.extension})` : ""}`.toUpperCase()
          : b.type === "dual_dialogue"
          ? `${b.left.map((x) => (x.type === "character" ? x.name : runsToPlain(x.runs))).join(" ")} / ${b.right
              .map((x) => (x.type === "character" ? x.name : runsToPlain(x.runs)))
              .join(" ")}`
          : runsToPlain(b.runs);
      paras.push(
        `<w:p><w:r><w:rPr><w:rFonts w:ascii="Courier Prime" w:hAnsi="Courier Prime"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${xmlEsc(
          txt
        )}</w:t></w:r></w:p>`
      );
    }
  } else {
    const nv = doc as NovelDoc;
    for (const b of nv.blocks) {
      if (b.type === "boneyard") continue;
      const txt =
        b.type === "chapter_heading" || b.type === "scene_heading"
          ? b.text
          : b.type === "scene_break"
          ? "* * *"
          : runsToPlain(b.runs);
      paras.push(
        `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(txt)}</w:t></w:r></w:p>`
      );
    }
  }

  const wTwips = paperSize === "a4" ? 11906 : 12240;
  const hTwips = paperSize === "a4" ? 16838 : 15840;
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join(
    ""
  )}<w:sectPr><w:pgSz w:w="${wTwips}" w:h="${hTwips}"/></w:sectPr></w:body></w:document>`;

  return buildZipStore([
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    },
    { name: "word/document.xml", content: documentXml },
  ]);
}
