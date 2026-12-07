import {
  InlineRun,
  NovelDoc,
  PanelContainer,
  PanelFormat,
  PanelHeight,
  PanelItem,
  PanelScriptDoc,
} from "../../types/luminis";

let panelSeq = 1;
export function nextPanelId(prefix = "pn"): string {
  panelSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${panelSeq}`;
}

function formatSpeakerForMd(raw?: string): string {
  const t = (raw || "CHARACTER").trim();
  if (!t) return "CHARACTER";
  const colon = t.indexOf(":");
  const noColon = colon >= 0 ? `${t.slice(0, colon).trim()} ${t.slice(colon + 1).trim()}`.trim() : t;
  const paren = noColon.indexOf("(");
  if (paren > 0) {
    return `${noColon.slice(0, paren).trim().toUpperCase()} ${noColon.slice(paren).trim()}`;
  }
  return noColon.toUpperCase();
}

export function serializePanelMarkdown(doc: PanelScriptDoc): string {
  const out: string[] = [
    "---",
    `title: ${doc.title || "Untitled"}`,
    `author: ${doc.author || ""}`,
    `format: ${doc.format}`,
    `issue: ${doc.issue_or_episode || "1"}`,
    "---",
    "",
  ];

  let continuousIdx = 0;
  doc.containers.forEach((c, cIdx) => {
    const label =
      doc.format === "comic"
        ? `PAGE ${cIdx + 1} (${c.panels.length} ${c.panels.length === 1 ? "Panel" : "Panels"})`
        : c.title || `EPISODE ${cIdx + 1}`;
    out.push(`# ${label}`);
    if (c.hook?.trim()) {
      out.push(`<!-- hook: ${c.hook.trim()} -->`);
    }
    out.push("");

    c.panels.forEach((p, pIdx) => {
      continuousIdx += 1;
      const pNum = doc.format === "comic" ? pIdx + 1 : continuousIdx;
      const numStr = doc.format === "webtoon" ? String(pNum).padStart(2, "0") : String(pNum);
      out.push(`## PANEL ${numStr} [${p.shot || "Medium"} | ${p.height || "standard"}]`);
      if (p.visual.trim()) {
        out.push(`@visual: ${p.visual.trim().replace(/\n/g, " ")}`);
      }
      for (const l of p.lines) {
        if (l.kind === "dialogue") {
          out.push(`@dialogue ${formatSpeakerForMd(l.character)}: ${l.text}`);
        } else if (l.kind === "caption") {
          out.push(`@caption: ${l.text}`);
        } else {
          out.push(`@sfx: ${l.text}`);
        }
      }
      if (p.scrollGapAfter) {
        out.push(`---scroll: ${p.scrollGapAfter}---`);
      }
      out.push("");
    });
  });

  return out.join("\n");
}

export function serializePanelPlainScript(doc: PanelScriptDoc): string {
  const out: string[] = [
    `${(doc.title || "UNTITLED").toUpperCase()} #${doc.issue_or_episode || "1"}`,
    doc.author ? `WRITTEN BY: ${doc.author}` : "",
    "=".repeat(56),
    "",
  ].filter(Boolean);

  let continuousIdx = 0;
  doc.containers.forEach((c, cIdx) => {
    const header =
      doc.format === "comic"
        ? `PAGE ${cIdx + 1} (${c.panels.length} ${c.panels.length === 1 ? "Panel" : "Panels"}) — ${
            (cIdx + 1) % 2 === 1 ? "ODD / RIGHT-HAND" : "EVEN / LEFT-HAND"
          }`
        : `${(c.title || `EPISODE ${cIdx + 1}`).toUpperCase()} (${c.panels.length} Panels)`;
    out.push(header);
    if (c.hook?.trim()) out.push(`HOOK: ${c.hook.trim()}`);
    out.push("");

    c.panels.forEach((p, pIdx) => {
      continuousIdx += 1;
      const pNum = doc.format === "comic" ? pIdx + 1 : continuousIdx;
      const numStr = doc.format === "webtoon" ? String(pNum).padStart(2, "0") : String(pNum);
      out.push(
        `PANEL ${numStr} [${p.shot || "Medium"}${
          doc.format === "webtoon" ? ` · ${p.height.toUpperCase()}` : ""
        }]`
      );
      if (p.visual.trim()) out.push(p.visual.trim());
      p.lines.forEach((l, li) => {
        if (l.kind === "dialogue") {
          out.push(`  ${li + 1}. ${(l.character || "CHARACTER").toUpperCase()}: ${l.text}`);
        } else if (l.kind === "caption") {
          out.push(`  ${li + 1}. CAPTION: ${l.text}`);
        } else {
          out.push(`  ${li + 1}. SFX: ${l.text.toUpperCase()}`);
        }
      });
      if (p.scrollGapAfter) {
        out.push(`  [ ${p.scrollGapAfter} ]`);
      }
      out.push("");
    });
    out.push("-".repeat(56), "");
  });

  return out.join("\n");
}

export function isPanelScriptMarkdown(raw: string): boolean {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
  if (!m) return false;
  return /^\s*format\s*:\s*(comic|webtoon)\s*$/im.test(m[1]);
}

export function parsePanelMarkdown(raw: string): PanelScriptDoc {
  const normalized = raw.replace(/\r\n/g, "\n");
  let format: PanelFormat = "comic";
  let title = "Untitled Script";
  let author = "";
  let issue = "1";
  let body = normalized;

  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(normalized);
  if (fm) {
    body = normalized.slice(fm[0].length);
    for (const line of fm[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const k = line.slice(0, idx).trim().toLowerCase();
      const v = line.slice(idx + 1).trim();
      if (k === "format" && (v === "comic" || v === "webtoon")) format = v;
      else if (k === "title") title = v;
      else if (k === "author") author = v;
      else if (k === "issue") issue = v;
    }
  }

  const containers: PanelContainer[] = [];
  let curContainer: PanelContainer | null = null;
  let curPanel: PanelItem | null = null;

  for (const rawLine of body.split("\n")) {
    const t = rawLine.trim();
    if (!t) continue;

    if (t.startsWith("# ")) {
      curContainer = {
        id: nextPanelId("pg"),
        title: t.slice(2).trim(),
        hook: "",
        panels: [],
      };
      containers.push(curContainer);
      curPanel = null;
      continue;
    }

    const hookMatch = /^<!--\s*hook:\s*(.*?)\s*-->$/.exec(t);
    if (hookMatch && curContainer) {
      curContainer.hook = hookMatch[1];
      continue;
    }

    if (t.startsWith("## ")) {
      if (!curContainer) {
        curContainer = {
          id: nextPanelId("pg"),
          title: format === "comic" ? "PAGE 1" : "EPISODE 1",
          hook: "",
          panels: [],
        };
        containers.push(curContainer);
      }
      const meta = /\[(.*?)\]/.exec(t);
      let shot = "Medium";
      let height: PanelHeight = "standard";
      if (meta) {
        const parts = meta[1].split("|").map((s) => s.trim());
        if (parts[0]) shot = parts[0];
        if (parts[1] === "tight" || parts[1] === "standard" || parts[1] === "tall") {
          height = parts[1];
        }
      }
      curPanel = {
        id: nextPanelId("pn"),
        shot,
        height,
        visual: "",
        lines: [],
        scrollGapAfter: null,
      };
      curContainer.panels.push(curPanel);
      continue;
    }

    if (!curPanel) continue;

    if (t.startsWith("@visual:")) {
      curPanel.visual = t.slice("@visual:".length).trim();
    } else if (t.startsWith("@dialogue ")) {
      const rest = t.slice("@dialogue ".length);
      const colon = rest.indexOf(":");
      const character = colon >= 0 ? rest.slice(0, colon).trim() : "CHARACTER";
      const text = colon >= 0 ? rest.slice(colon + 1).trim() : rest.trim();
      curPanel.lines.push({ id: nextPanelId("ln"), kind: "dialogue", character, text });
    } else if (t.startsWith("@caption:")) {
      curPanel.lines.push({
        id: nextPanelId("ln"),
        kind: "caption",
        text: t.slice("@caption:".length).trim(),
      });
    } else if (t.startsWith("@sfx:")) {
      curPanel.lines.push({
        id: nextPanelId("ln"),
        kind: "sfx",
        text: t.slice("@sfx:".length).trim(),
      });
    } else if (t.startsWith("---scroll:") && t.endsWith("---")) {
      curPanel.scrollGapAfter = t.slice("---scroll:".length, -3).trim();
    }
  }

  if (containers.length === 0) {
    containers.push({
      id: nextPanelId("pg"),
      title: format === "comic" ? "PAGE 1" : "EPISODE 1",
      hook: "",
      panels: [
        {
          id: nextPanelId("pn"),
          shot: "Wide",
          height: "standard",
          visual: "",
          lines: [],
        },
      ],
    });
  }

  return { format, title, author, issue_or_episode: issue, containers };
}

export function countPanelScriptStats(doc: PanelScriptDoc): {
  containers: number;
  panels: number;
  words: number;
  balloonsOverBudget: number;
} {
  const balloonLimit = doc.format === "webtoon" ? 25 : 30;
  let panels = 0;
  let words = 0;
  let balloonsOverBudget = 0;
  for (const c of doc.containers) {
    panels += c.panels.length;
    for (const p of c.panels) {
      words += p.visual.trim() ? p.visual.trim().split(/\s+/).length : 0;
      for (const l of p.lines) {
        const w = l.text.trim() ? l.text.trim().split(/\s+/).length : 0;
        words += w;
        if (l.kind !== "sfx" && w > balloonLimit) balloonsOverBudget += 1;
      }
    }
  }
  return { containers: doc.containers.length, panels, words, balloonsOverBudget };
}

/**
 * Generates clean HTML for Web Novel platforms (Royal Road, Wattpad, Substack, Webnovel).
 */
export function serializeNovelToCleanHtml(doc: NovelDoc): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const runsToHtml = (runs: InlineRun[]) =>
    runs
      .map((r) => {
        if (r.kind !== "text") return "";
        let t = esc(r.text);
        if (r.bold) t = `<strong>${t}</strong>`;
        if (r.italic) t = `<em>${t}</em>`;
        if (r.underline) t = `<u>${t}</u>`;
        if (r.strike) t = `<del>${t}</del>`;
        return t;
      })
      .join("");

  const out: string[] = [];
  for (const b of doc.blocks) {
    if (b.type === "boneyard") continue;
    if (b.type === "chapter_heading") out.push(`<h2>${esc(b.text)}</h2>`);
    else if (b.type === "scene_heading") out.push(`<h3>${esc(b.text)}</h3>`);
    else if (b.type === "scene_break") out.push("<hr />");
    else if (b.type === "block_quote") {
      out.push(`<blockquote><p>${runsToHtml(b.runs)}</p></blockquote>`);
    } else {
      out.push(`<p>${runsToHtml(b.runs)}</p>`);
    }
  }
  return out.join("\n");
}
