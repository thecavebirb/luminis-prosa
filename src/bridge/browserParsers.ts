import {
  DualColumnBlock,
  InlineRun,
  NovelBlock,
  NovelDoc,
  NovelMetadata,
  ScreenplayBlock,
  ScreenplayDoc,
  TitlePageEntry,
} from "../types/luminis";

let bSeq = 1;
function nextId(prefix: string): string {
  bSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${bSeq}`;
}

// ================= FOUNTAIN PARSER =================

function parseFountainInline(input: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let buf = "";
  let bold = false;
  let italic = false;
  let underline = false;

  const flush = () => {
    if (!buf) return;
    const prev = runs[runs.length - 1];
    if (
      prev &&
      prev.kind === "text" &&
      Boolean(prev.bold) === bold &&
      Boolean(prev.italic) === italic &&
      Boolean(prev.underline) === underline
    ) {
      prev.text += buf;
    } else {
      runs.push({ kind: "text", text: buf, bold, italic, underline });
    }
    buf = "";
  };

  const hasClosing = (rest: string, marker: string) => {
    const nl = rest.indexOf("\n");
    const slice = nl >= 0 ? rest.slice(0, nl) : rest;
    return slice.includes(marker);
  };

  let i = 0;
  while (i < input.length) {
    if (input[i] === "\\" && i + 1 < input.length) {
      const n = input[i + 1];
      if (n === "*" || n === "_" || n === "[" || n === "]" || n === "\\") {
        buf += n;
        i += 2;
        continue;
      }
    }
    if (input.startsWith("[[", i)) {
      const close = input.indexOf("]]", i + 2);
      if (close >= 0) {
        flush();
        runs.push({ kind: "note", text: input.slice(i + 2, close).trim() });
        i = close + 2;
        continue;
      }
    }
    if (input.startsWith("***", i)) {
      if ((bold && italic) || hasClosing(input.slice(i + 3), "***")) {
        flush();
        bold = !bold;
        italic = !italic;
        i += 3;
        continue;
      }
    }
    if (input.startsWith("**", i)) {
      if (bold || hasClosing(input.slice(i + 2), "**")) {
        flush();
        bold = !bold;
        i += 2;
        continue;
      }
    }
    if (input[i] === "*") {
      if (italic || hasClosing(input.slice(i + 1), "*")) {
        flush();
        italic = !italic;
        i += 1;
        continue;
      }
    }
    if (input[i] === "_") {
      if (underline || hasClosing(input.slice(i + 1), "_")) {
        flush();
        underline = !underline;
        i += 1;
        continue;
      }
    }
    buf += input[i];
    i += 1;
  }
  flush();
  return runs.length ? runs : [{ kind: "text", text: "" }];
}

function isStandardSlug(trimmed: string): boolean {
  const up = trimmed.toUpperCase();
  return [
    "INT./EXT.",
    "INT/EXT.",
    "I/E.",
    "INT.",
    "EXT.",
    "EST.",
    "INT ",
    "EXT ",
    "INT./EXT ",
    "INT/EXT ",
    "I/E ",
  ].some((p) => up.startsWith(p));
}

function isCharacterCue(trimmed: string): boolean {
  if (trimmed.startsWith("@") && trimmed.length > 1) return true;
  const check = trimmed.replace(/\^+$/, "").trim();
  if (!check) return false;
  const p = check.indexOf("(");
  const base = p >= 0 ? check.slice(0, p).trim() : check;
  if (!base) return false;
  return /[A-Z]/.test(base) && !/[a-z]/.test(base);
}

function parseCharacterHeader(trimmed: string) {
  const forced = trimmed.startsWith("@");
  let work = forced ? trimmed.slice(1).trim() : trimmed;
  const dual = work.endsWith("^");
  if (dual) work = work.replace(/\^+$/, "").trim();
  const p = work.indexOf("(");
  if (p > 0 && work.endsWith(")")) {
    return {
      name: work.slice(0, p).trim(),
      extension: work.slice(p + 1, -1).trim() || null,
      forced,
      dual,
    };
  }
  return { name: work, extension: null, forced, dual };
}

export function parseFountainBrowser(input: string): ScreenplayDoc {
  const lines = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i += 1;

  // Title Page detection
  const titlePage: TitlePageEntry[] = [];
  const startIdx = i;
  let hasTitlePage = false;
  if (i < lines.length && /^[A-Za-z0-9 _-]+:/.test(lines[i])) {
    const tempEntries: TitlePageEntry[] = [];
    let ok = true;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) {
        i += 1;
        break;
      }
      const m = /^([A-Za-z0-9 _-]+):(.*)$/.exec(l);
      if (m) {
        const val = m[2].trim();
        tempEntries.push({ key: m[1].trim(), values: val ? [val] : [] });
      } else if ((l.startsWith("   ") || l.startsWith("\t")) && tempEntries.length) {
        tempEntries[tempEntries.length - 1].values.push(l.trim());
      } else {
        ok = false;
        break;
      }
      i += 1;
    }
    if (ok && tempEntries.length > 0) {
      titlePage.push(...tempEntries);
      hasTitlePage = true;
    }
  }
  if (!hasTitlePage) i = startIdx;

  const blocks: ScreenplayBlock[] = [];
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("/*")) {
      let bone = trimmed.slice(2);
      const end = bone.indexOf("*/");
      if (end >= 0) {
        bone = bone.slice(0, end);
        i += 1;
      } else {
        i += 1;
        while (i < lines.length) {
          const l = lines[i];
          const close = l.indexOf("*/");
          if (close >= 0) {
            bone += "\n" + l.slice(0, close);
            i += 1;
            break;
          }
          bone += "\n" + l;
          i += 1;
        }
      }
      blocks.push({ type: "boneyard", id: nextId("sb"), text: bone.trim() });
      continue;
    }

    if (trimmed.length >= 3 && /^=+$/.test(trimmed)) {
      blocks.push({ type: "page_break", id: nextId("sb") });
      i += 1;
      continue;
    }
    if (trimmed.startsWith("#")) {
      const m = /^(#+)\s*(.*)$/.exec(trimmed)!;
      blocks.push({
        type: "section",
        id: nextId("sb"),
        depth: Math.min(6, m[1].length),
        text: m[2].trim(),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
      blocks.push({
        type: "synopsis",
        id: nextId("sb"),
        text: trimmed.replace(/^=+/, "").trim(),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith(">") && trimmed.endsWith("<") && trimmed.length >= 2) {
      blocks.push({
        type: "centered",
        id: nextId("sb"),
        runs: parseFountainInline(trimmed.slice(1, -1).trim()),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith("~")) {
      blocks.push({
        type: "lyric",
        id: nextId("sb"),
        runs: parseFountainInline(trimmed.slice(1).trimStart()),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith(">")) {
      blocks.push({
        type: "transition",
        id: nextId("sb"),
        runs: parseFountainInline(trimmed.replace(/^>+/, "").trim()),
        forced: true,
      });
      i += 1;
      continue;
    }

    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextBlank = i + 1 >= lines.length || !lines[i + 1].trim();

    if (line.startsWith("!")) {
      blocks.push({
        type: "action",
        id: nextId("sb"),
        runs: parseFountainInline(line.slice(1)),
        forced: true,
      });
      i += 1;
      continue;
    }

    const forcedSlug = trimmed.startsWith(".") && !trimmed.startsWith("..") && trimmed.length > 1;
    if (forcedSlug || (prevBlank && isStandardSlug(trimmed))) {
      let raw = forcedSlug ? trimmed.slice(1).trim() : trimmed;
      let sceneNumber: string | null = null;
      const snMatch = /^(.*?)#([A-Za-z0-9.-]+)#\s*$/.exec(raw);
      if (snMatch) {
        raw = snMatch[1].trim();
        sceneNumber = snMatch[2];
      }
      blocks.push({
        type: "scene_heading",
        id: nextId("sb"),
        runs: parseFountainInline(raw),
        scene_number: sceneNumber,
        forced: forcedSlug,
      });
      i += 1;
      continue;
    }

    if (prevBlank && nextBlank && !/[a-z]/.test(trimmed) && trimmed.endsWith("TO:")) {
      blocks.push({
        type: "transition",
        id: nextId("sb"),
        runs: parseFountainInline(trimmed),
        forced: false,
      });
      i += 1;
      continue;
    }

    if (prevBlank && !nextBlank && isCharacterCue(trimmed)) {
      const hdr = parseCharacterHeader(trimmed);
      const speech: ScreenplayBlock[] = [
        {
          type: "character",
          id: nextId("sb"),
          name: hdr.name,
          extension: hdr.extension,
          forced: hdr.forced,
          dual: hdr.dual,
        },
      ];
      i += 1;
      while (i < lines.length) {
        const dl = lines[i];
        const dt = dl.trim();
        if (!dt) {
          if (dl === "  " && i + 1 < lines.length && lines[i + 1].trim()) {
            speech.push({ type: "dialogue", id: nextId("sb"), runs: [{ kind: "text", text: "" }] });
            i += 1;
            continue;
          }
          break;
        }
        if (dt.startsWith("(") && dt.endsWith(")")) {
          speech.push({
            type: "parenthetical",
            id: nextId("sb"),
            runs: parseFountainInline(dt),
          });
        } else {
          speech.push({
            type: "dialogue",
            id: nextId("sb"),
            runs: parseFountainInline(dl.trimEnd()),
          });
        }
        i += 1;
      }

      if (hdr.dual) {
        let charPos = blocks.length - 1;
        while (
          charPos >= 0 &&
          (blocks[charPos].type === "dialogue" || blocks[charPos].type === "parenthetical")
        ) {
          charPos -= 1;
        }
        if (charPos >= 0 && blocks[charPos].type === "character") {
          const prevSpeech = blocks.splice(charPos);
          const toCol = (arr: ScreenplayBlock[]): DualColumnBlock[] =>
            arr.map((x) =>
              x.type === "character"
                ? {
                    type: "character",
                    id: x.id,
                    name: x.name,
                    extension: x.extension,
                    forced: x.forced,
                  }
                : x.type === "parenthetical"
                ? { type: "parenthetical", id: x.id, runs: x.runs }
                : { type: "dialogue", id: x.id, runs: (x as Extract<ScreenplayBlock, { type: "dialogue" }>).runs }
            );
          blocks.push({
            type: "dual_dialogue",
            id: nextId("dual"),
            left: toCol(prevSpeech),
            right: toCol(speech),
          });
          continue;
        }
      }

      blocks.push(...speech);
      continue;
    }

    let actionText = line.trimEnd();
    i += 1;
    while (i < lines.length) {
      const nl = lines[i];
      const nt = nl.trim();
      if (
        !nt ||
        nt.startsWith("#") ||
        (nt.startsWith("=") && !nt.startsWith("==")) ||
        /^=+$/.test(nt) ||
        nt.startsWith("/*") ||
        nt.startsWith(">") ||
        nt.startsWith("~") ||
        nl.startsWith("!") ||
        (nt.startsWith(".") && !nt.startsWith(".."))
      ) {
        break;
      }
      actionText += "\n" + nl.trimEnd();
      i += 1;
    }
    blocks.push({
      type: "action",
      id: nextId("sb"),
      runs: parseFountainInline(actionText),
      forced: false,
    });
  }

  return { title_page: titlePage, blocks };
}

// ================= NOVEL MARKDOWN PARSER =================

function parseMdInline(input: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let buf = "";
  let bold = false;
  let italic = false;
  let underline = false;
  let strike = false;

  const flush = () => {
    if (!buf) return;
    const prev = runs[runs.length - 1];
    if (
      prev &&
      prev.kind === "text" &&
      Boolean(prev.bold) === bold &&
      Boolean(prev.italic) === italic &&
      Boolean(prev.underline) === underline &&
      Boolean(prev.strike) === strike
    ) {
      prev.text += buf;
    } else {
      runs.push({ kind: "text", text: buf, bold, italic, underline, strike });
    }
    buf = "";
  };

  let i = 0;
  while (i < input.length) {
    if (input[i] === "\\" && i + 1 < input.length) {
      buf += input[i + 1];
      i += 2;
      continue;
    }
    if (input.startsWith("<!--", i)) {
      const close = input.indexOf("-->", i + 4);
      if (close >= 0) {
        const inner = input.slice(i + 4, close).trim();
        if (inner.startsWith("note:")) {
          flush();
          runs.push({ kind: "note", text: inner.slice(5).trim() });
          i = close + 3;
          continue;
        }
      }
    }
    if (input.startsWith("<u>", i) && !underline && input.includes("</u>", i + 3)) {
      flush();
      underline = true;
      i += 3;
      continue;
    }
    if (input.startsWith("</u>", i) && underline) {
      flush();
      underline = false;
      i += 4;
      continue;
    }
    if (input.startsWith("~~", i) && (strike || input.includes("~~", i + 2))) {
      flush();
      strike = !strike;
      i += 2;
      continue;
    }
    if (input.startsWith("***", i) && ((bold && italic) || input.includes("***", i + 3))) {
      flush();
      bold = !bold;
      italic = !italic;
      i += 3;
      continue;
    }
    if (input.startsWith("**", i) && (bold || input.includes("**", i + 2))) {
      flush();
      bold = !bold;
      i += 2;
      continue;
    }
    if (input[i] === "*" && (italic || input.includes("*", i + 1))) {
      flush();
      italic = !italic;
      i += 1;
      continue;
    }
    buf += input[i];
    i += 1;
  }
  flush();
  return runs.length ? runs : [{ kind: "text", text: "" }];
}

export function parseNovelMarkdownBrowser(input: string): NovelDoc {
  const norm = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const metadata: NovelMetadata = {
    title: "",
    subtitle: "",
    author: "",
    surname: "",
    draft_date: "",
    target_words: null,
    cover_style: "",
    cover_bg: "",
    cover_text: "",
    cover_accent: "",
    cover_image: "",
    extra: [],
  };

  let body = norm;
  if (norm.startsWith("---\n")) {
    const close = norm.indexOf("\n---", 4);
    if (close >= 0) {
      const yaml = norm.slice(4, close);
      for (const line of yaml.split("\n")) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const c = t.indexOf(":");
        if (c < 0) continue;
        const k = t.slice(0, c).trim().toLowerCase();
        let v = t.slice(c + 1).trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        ) {
          v = v.slice(1, -1).replace(/\\"/g, '"');
        }
        if (k === "title") metadata.title = v;
        else if (k === "subtitle") metadata.subtitle = v;
        else if (k === "author") metadata.author = v;
        else if (k === "surname") metadata.surname = v;
        else if (k === "draft_date" || k === "date") metadata.draft_date = v;
        else if (k === "target_words") metadata.target_words = Number(v) || null;
        else if (k === "cover_style") metadata.cover_style = v;
        else if (k === "cover_bg") metadata.cover_bg = v;
        else if (k === "cover_text") metadata.cover_text = v;
        else if (k === "cover_accent") metadata.cover_accent = v;
        else if (k === "cover_image") metadata.cover_image = v;
        else metadata.extra.push([t.slice(0, c).trim(), v]);
      }
      body = norm.slice(close + 4).replace(/^\n/, "");
    }
  }

  const blocks: NovelBlock[] = [];
  const lines = body.split("\n");
  let i = 0;

  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      i += 1;
      continue;
    }

    if (t.startsWith("<!-- boneyard")) {
      const bodyLines: string[] = [];
      const after = t.slice("<!-- boneyard".length);
      const inlineEnd = after.indexOf("-->");
      if (inlineEnd >= 0) {
        const text = after.slice(0, inlineEnd).replace(/^:/, "").trim();
        blocks.push({ type: "boneyard", id: nextId("nb"), text });
        i += 1;
        continue;
      }
      const firstRest = after.replace(/^:/, "").trim();
      if (firstRest) bodyLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const endIdx = lines[i].indexOf("-->");
        if (endIdx >= 0) {
          const before = lines[i].slice(0, endIdx).trimEnd();
          if (before.trim()) bodyLines.push(before);
          i += 1;
          break;
        }
        bodyLines.push(lines[i].trimEnd());
        i += 1;
      }
      blocks.push({
        type: "boneyard",
        id: nextId("nb"),
        text: bodyLines.join("\n").trim(),
      });
      continue;
    }

    const synMatch = /^<!--\s*synopsis:\s*(.*?)\s*-->$/.exec(t);
    if (synMatch) {
      const last = blocks[blocks.length - 1];
      if (last && (last.type === "chapter_heading" || last.type === "scene_heading")) {
        last.synopsis = synMatch[1];
        i += 1;
        continue;
      }
    }

    if (t === "***" || t === "* * *" || t === "---" || t === "* * * *") {
      blocks.push({ type: "scene_break", id: nextId("nb") });
      i += 1;
      continue;
    }
    if (t.startsWith("# ")) {
      blocks.push({
        type: "chapter_heading",
        id: nextId("nb"),
        text: t.slice(2).trim(),
        synopsis: null,
      });
      i += 1;
      continue;
    }
    if (t.startsWith("## ")) {
      blocks.push({
        type: "scene_heading",
        id: nextId("nb"),
        text: t.slice(3).trim(),
        synopsis: null,
      });
      i += 1;
      continue;
    }
    if (t.startsWith(">")) {
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        q.push(lines[i].trim().slice(1).trimStart());
        i += 1;
      }
      blocks.push({
        type: "block_quote",
        id: nextId("nb"),
        runs: parseMdInline(q.join(" ")),
      });
      continue;
    }

    const p: string[] = [];
    while (i < lines.length) {
      const lt = lines[i].trim();
      if (
        !lt ||
        lt.startsWith("# ") ||
        lt.startsWith("## ") ||
        lt.startsWith(">") ||
        lt === "***" ||
        lt === "* * *" ||
        lt === "---" ||
        lt.startsWith("<!-- boneyard") ||
        /^<!--\s*synopsis:/.test(lt)
      ) {
        break;
      }
      p.push(lines[i].trimEnd());
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      id: nextId("nb"),
      runs: parseMdInline(p.join(" ")),
    });
  }

  return { metadata, blocks };
}

// ================= FDX XML PARSER =================

export function parseFdxBrowser(xml: string): ScreenplayDoc {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xml, "application/xml");
  const titlePage: TitlePageEntry[] = [];
  const blocks: ScreenplayBlock[] = [];

  const extractRuns = (para: Element): InlineRun[] => {
    const runs: InlineRun[] = [];
    for (const child of Array.from(para.children)) {
      if (child.tagName === "Text") {
        const style = child.getAttribute("Style") || "";
        const txt = child.textContent || "";
        if (txt) {
          runs.push({
            kind: "text",
            text: txt,
            bold: style.includes("Bold"),
            italic: style.includes("Italic"),
            underline: style.includes("Underline"),
          });
        }
      } else if (child.tagName === "ScriptNote") {
        const noteText = (child.textContent || "").trim();
        if (noteText) runs.push({ kind: "note", text: noteText });
      }
    }
    return runs.length ? runs : [{ kind: "text", text: "" }];
  };

  const titleContent = xmlDoc.querySelector("FinalDraft > TitlePage > Content");
  if (titleContent) {
    const centers: string[] = [];
    const lefts: string[] = [];
    const rights: string[] = [];
    for (const p of Array.from(titleContent.children)) {
      if (p.tagName !== "Paragraph") continue;
      const txt = (p.textContent || "").trim();
      if (!txt) continue;
      const align = p.getAttribute("Alignment") || "Center";
      if (align === "Left") lefts.push(txt);
      else if (align === "Right") rights.push(txt);
      else centers.push(txt);
    }
    if (centers.length) {
      titlePage.push({ key: "Title", values: [centers[0]] });
      if (centers[1]) titlePage.push({ key: "Credit", values: [centers[1]] });
      if (centers.length > 2) titlePage.push({ key: "Author", values: centers.slice(2) });
    }
    if (lefts.length) titlePage.push({ key: "Contact", values: lefts });
    if (rights.length) titlePage.push({ key: "Draft date", values: rights });
  }

  const contentEl = xmlDoc.querySelector("FinalDraft > Content");
  if (contentEl) {
    for (const child of Array.from(contentEl.children)) {
      if (child.tagName !== "Paragraph") continue;
      const dualEl = child.querySelector(":scope > DualDialogue");
      if (dualEl) {
        const left: DualColumnBlock[] = [];
        const right: DualColumnBlock[] = [];
        let colIdx = 0;
        for (const dp of Array.from(dualEl.children)) {
          if (dp.tagName !== "Paragraph") continue;
          const pt = dp.getAttribute("Type") || "Dialogue";
          if (pt === "Character" && left.length > 0) colIdx = 1;
          const runs = extractRuns(dp);
          const target = colIdx === 0 ? left : right;
          if (pt === "Character") {
            const raw = runs.map((r) => (r.kind === "text" ? r.text : "")).join("").trim();
            const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(raw);
            target.push({
              type: "character",
              id: nextId("dc"),
              name: m ? m[1] : raw,
              extension: m ? m[2] : null,
            });
          } else if (pt === "Parenthetical") {
            target.push({ type: "parenthetical", id: nextId("dp"), runs });
          } else {
            target.push({ type: "dialogue", id: nextId("dd"), runs });
          }
        }
        blocks.push({ type: "dual_dialogue", id: nextId("dual"), left, right });
        continue;
      }

      const pt = child.getAttribute("Type") || "Action";
      const align = child.getAttribute("Alignment");
      const sceneProps = child.querySelector(":scope > SceneProperties");
      const sceneNum =
        child.getAttribute("Number") || sceneProps?.getAttribute("Number") || null;
      const runs = extractRuns(child);

      if (align === "Center" && pt === "Action") {
        blocks.push({ type: "centered", id: nextId("fdx"), runs });
      } else if (pt === "Scene Heading") {
        blocks.push({
          type: "scene_heading",
          id: nextId("fdx"),
          runs,
          scene_number: sceneNum,
        });
      } else if (pt === "Character") {
        const raw = runs.map((r) => (r.kind === "text" ? r.text : "")).join("").trim();
        const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(raw);
        blocks.push({
          type: "character",
          id: nextId("fdx"),
          name: m ? m[1] : raw,
          extension: m ? m[2] : null,
        });
      } else if (pt === "Parenthetical") {
        blocks.push({ type: "parenthetical", id: nextId("fdx"), runs });
      } else if (pt === "Dialogue") {
        blocks.push({ type: "dialogue", id: nextId("fdx"), runs });
      } else if (pt === "Transition") {
        blocks.push({ type: "transition", id: nextId("fdx"), runs });
      } else if (pt === "Lyrics") {
        blocks.push({ type: "lyric", id: nextId("fdx"), runs });
      } else {
        blocks.push({ type: "action", id: nextId("fdx"), runs });
      }
    }
  }

  return { title_page: titlePage, blocks };
}
