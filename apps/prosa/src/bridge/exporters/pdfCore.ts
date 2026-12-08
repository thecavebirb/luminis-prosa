import { InlineRun } from "../../types/luminis";

// ================= PDF 1.4 BUILDER (Base14 Courier & Times) =================

export const ENC = new TextEncoder();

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

export function pdfEsc(s: string): string {
  const clean = toWinAnsiSafe(s);
  return clean
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function hexToRgbNorm(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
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

export function drawWatermarkOp(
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

export interface PdfPageSpec {
  width: number;
  height: number;
  ops: string[];
}

export function compilePdf(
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

export function fontRef(bold?: boolean, italic?: boolean): string {
  if (bold && italic) return "/F4";
  if (bold) return "/F2";
  if (italic) return "/F3";
  return "/F1";
}

export function runsToPlain(runs: InlineRun[]): string {
  return runs
    .filter((r): r is Extract<InlineRun, { kind: "text" }> => r.kind === "text")
    .map((r) => r.text)
    .join("");
}

export function drawLineRuns(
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

export function wrapRunsCourier(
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

