import { PanelContainer, PanelFormat, PanelScriptDoc } from "../../types/luminis";

/**
 * Formats a stored speaker string like "MAN (weak)" or "VANCE" into Porter/Dark Horse cue form:
 * "MAN: (weak)" or "VANCE:". Preserves already-formatted cues like "CREATURE/SFX:" or "MAN: (weak)".
 */
export function formatPorterCharacterCue(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "CHARACTER:";
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx >= 0) {
    const speaker = trimmed.slice(0, colonIdx).trim().toUpperCase();
    const rest = trimmed.slice(colonIdx + 1).trim();
    return rest ? `${speaker}: ${rest}` : `${speaker}:`;
  }
  const parenIdx = trimmed.indexOf("(");
  if (parenIdx > 0) {
    const speaker = trimmed.slice(0, parenIdx).trim().toUpperCase();
    const paren = trimmed.slice(parenIdx).trim();
    return `${speaker}: ${paren}`;
  }
  return `${trimmed.toUpperCase()}:`;
}

/**
 * Normalizes a character cue into PanelLine.character without an embedded colon so Markdown
 * `@dialogue SPEAKER (cue): text` round-trips losslessly while preserving lowercase cues like "(weak)".
 */
export function normalizeStoredCharacter(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "CHARACTER";
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx >= 0) {
    const speaker = trimmed.slice(0, colonIdx).trim().toUpperCase();
    const rest = trimmed.slice(colonIdx + 1).trim();
    return rest ? `${speaker} ${rest}` : speaker || "CHARACTER";
  }
  const parenIdx = trimmed.indexOf("(");
  if (parenIdx > 0) {
    const speaker = trimmed.slice(0, parenIdx).trim().toUpperCase();
    const paren = trimmed.slice(parenIdx).trim();
    return `${speaker} ${paren}`;
  }
  return trimmed.toUpperCase();
}

/**
 * Strips leading auto-numbered prefix ("PAGE 1", "EPISODE 1", "PAGE 1 (2 Panels)") so the
 * editable suffix on a page_heading stays clean and never duplicates "PAGE 1 PAGE 1".
 */
export function stripPagePrefix(raw: string, format: PanelFormat): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (format === "comic") {
    const m = /^PAGE\s+\d+(?:\s*\(\d+\s+Panels?\))?\s*(.*)$/i.exec(trimmed);
    return m ? m[1].trim() : trimmed;
  }
  const m = /^EPISODE\s+\d+\s*(.*)$/i.exec(trimmed);
  return m ? m[1].trim() : trimmed;
}

export function buildPanelRunningHeader(doc: PanelScriptDoc): string {
  const title = (doc.title || "TITLE").trim().toUpperCase();
  const issueVal = (doc.issue_or_episode || "").trim();
  const issue = issueVal
    ? doc.format === "webtoon"
      ? `EP. ${issueVal}`
      : `#${issueVal}`
    : doc.format === "webtoon"
    ? "WEBTOON"
    : "ISSUE #1";
  const author = (doc.author || "WRITER").trim().toUpperCase();
  return `${title} / ${issue} / ${author}`;
}

export function buildPanelCoverTitle(doc: PanelScriptDoc, separator = "|"): string {
  const rawTitle = (doc.title || "UNTITLED SCRIPT").trim().toUpperCase();
  const issueVal = (doc.issue_or_episode || "").trim();
  if (!issueVal) return rawTitle;
  return doc.format === "webtoon"
    ? `${rawTitle} ${separator} EP. ${issueVal}`
    : `${rawTitle} #${issueVal}`;
}

export function formatPanelContainerHeading(
  doc: PanelScriptDoc,
  container: PanelContainer,
  index: number
): string {
  if (doc.format === "webtoon") {
    return (container.title.trim() || `EPISODE ${index + 1}`).toUpperCase();
  }
  const suffix = stripPagePrefix(container.title, "comic").toUpperCase();
  if (!suffix) return `PAGE ${index + 1}`;
  return suffix.startsWith(":")
    ? `PAGE ${index + 1}${suffix}`
    : `PAGE ${index + 1} ${suffix}`;
}

export interface PanelScriptStats {
  containers: number;
  panels: number;
  balloons: number;
  sfx: number;
  words: number;
  balloonsOverBudget: number;
}

export function countPanelScriptStats(doc: PanelScriptDoc): PanelScriptStats {
  const balloonLimit = doc.format === "webtoon" ? 25 : 30;
  let panels = 0;
  let balloons = 0;
  let sfx = 0;
  let words = 0;
  let balloonsOverBudget = 0;

  for (const c of doc.containers) {
    panels += c.panels.length;
    for (const p of c.panels) {
      words += p.visual.trim() ? p.visual.trim().split(/\s+/).length : 0;
      for (const l of p.lines) {
        const w = l.text.trim() ? l.text.trim().split(/\s+/).length : 0;
        words += w;
        if (l.kind === "sfx") {
          sfx += 1;
        } else {
          balloons += 1;
          if (w > balloonLimit) balloonsOverBudget += 1;
        }
      }
    }
  }

  return {
    containers: doc.containers.length,
    panels,
    balloons,
    sfx,
    words,
    balloonsOverBudget,
  };
}
