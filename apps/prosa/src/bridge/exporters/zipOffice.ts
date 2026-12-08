import { NovelDoc, PaperSize, ScreenplayDoc } from "../../types/luminis";
import { xmlEsc } from "./fdx";
import { ENC, runsToPlain } from "./pdfCore";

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
