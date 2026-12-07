import { Node as PMNode } from "prosemirror-model";
import {
  PanelContainer,
  PanelFormat,
  PanelHeight,
  PanelItem,
  PanelScriptDoc,
} from "../../types/luminis";
import { nextPanelId } from "./panelSerializer";
import { panelSchema } from "./schema";

export interface PanelDocMeta {
  format: PanelFormat;
  title: string;
  author: string;
  issue_or_episode: string;
}

function makeTextContent(text: string): PMNode[] {
  return text ? [panelSchema.text(text)] : [];
}

/**
 * Formats a stored speaker string like "MAN (weak)" or "VANCE" into Porter/Dark Horse cue form:
 * "MAN: (weak)" or "VANCE:". Preserves already-formatted cues like "CREATURE/SFX:" or "MAN: (weak)".
 */
export function formatPorterCharacterCue(raw: string): string {
  const trimmed = raw.trim();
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
function normalizeStoredCharacter(raw: string): string {
  const trimmed = raw.trim();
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
function stripPagePrefix(raw: string, format: PanelFormat): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (format === "comic") {
    const m = /^PAGE\s+\d+(?:\s*\(\d+\s+Panels?\))?\s*(.*)$/i.exec(trimmed);
    return m ? m[1].trim() : trimmed;
  }
  const m = /^EPISODE\s+\d+\s*(.*)$/i.exec(trimmed);
  return m ? m[1].trim() : trimmed;
}

function inferShotFromVisual(text: string, fallback: string): string {
  const lower = text.trim().toLowerCase();
  if (lower.startsWith("establishing")) return "Establishing";
  if (lower.startsWith("full bleed") || lower.startsWith("splash")) return "Full Bleed";
  if (lower.startsWith("extreme close")) return "Extreme Close-Up";
  if (lower.startsWith("close-up") || lower.startsWith("close up")) return "Close-Up";
  if (lower.startsWith("wide")) return "Wide";
  return fallback || "Medium";
}

export function panelDocToPM(doc: PanelScriptDoc): PMNode {
  const nodes: PMNode[] = [];
  const isWebtoon = doc.format === "webtoon";

  // Top bold script title line (Kenny Porter: "Your Groundbreaking Comic Book Script")
  nodes.push(
    panelSchema.nodes.script_title.create(
      { id: "pn-script-title" },
      makeTextContent(doc.title.trim() || (isWebtoon ? "Untitled Webtoon" : "Untitled Comic"))
    )
  );

  for (let cIdx = 0; cIdx < doc.containers.length; cIdx++) {
    const c = doc.containers[cIdx];
    const suffix = stripPagePrefix(c.title, doc.format);
    nodes.push(
      panelSchema.nodes.page_heading.create(
        { id: c.id || nextPanelId("pg") },
        makeTextContent(suffix)
      )
    );

    if (c.hook?.trim()) {
      nodes.push(
        panelSchema.nodes.hook.create(
          { id: nextPanelId("hk") },
          makeTextContent(c.hook.trim())
        )
      );
    }

    for (let pIdx = 0; pIdx < c.panels.length; pIdx++) {
      const p = c.panels[pIdx];
      const shot = p.shot?.trim() || "Medium";
      const height: PanelHeight = p.height || "standard";
      const visualParas = p.visual.trim() ? p.visual.split("\n") : [""];

      // First paragraph sits inline after bold "Panel N. "
      nodes.push(
        panelSchema.nodes.panel.create(
          { id: p.id || nextPanelId("pn"), shot, height },
          makeTextContent(visualParas[0] || "")
        )
      );

      // Additional visual paragraphs inside the same panel use continuation visual nodes
      for (let vi = 1; vi < visualParas.length; vi++) {
        if (visualParas[vi].trim()) {
          nodes.push(
            panelSchema.nodes.visual.create(
              { id: nextPanelId("vis") },
              makeTextContent(visualParas[vi])
            )
          );
        }
      }

      for (const l of p.lines) {
        if (l.kind === "dialogue") {
          nodes.push(
            panelSchema.nodes.character.create(
              { id: nextPanelId("ch") },
              makeTextContent(formatPorterCharacterCue(l.character || "CHARACTER"))
            )
          );
          nodes.push(
            panelSchema.nodes.dialogue.create(
              { id: l.id || nextPanelId("ln") },
              makeTextContent(l.text)
            )
          );
        } else if (l.kind === "caption") {
          nodes.push(
            panelSchema.nodes.caption.create(
              { id: l.id || nextPanelId("ln") },
              makeTextContent(l.text)
            )
          );
        } else {
          nodes.push(
            panelSchema.nodes.sfx.create(
              { id: l.id || nextPanelId("ln") },
              makeTextContent(l.text)
            )
          );
        }
      }

      if (p.scrollGapAfter?.trim()) {
        nodes.push(
          panelSchema.nodes.scroll_cue.create(
            { id: nextPanelId("sc") },
            makeTextContent(p.scrollGapAfter.trim())
          )
        );
      }
    }
  }

  if (nodes.length <= 1) {
    nodes.push(
      panelSchema.nodes.page_heading.create({ id: nextPanelId("pg") }),
      panelSchema.nodes.panel.create({
        id: nextPanelId("pn"),
        shot: "Wide",
        height: "standard",
      })
    );
  }

  return panelSchema.nodes.doc.create(null, nodes);
}

export function pmToPanelDoc(pmDoc: PMNode, meta: PanelDocMeta): PanelScriptDoc {
  const containers: PanelContainer[] = [];
  let title = meta.title;
  let curContainer: PanelContainer | null = null;
  let curPanel: PanelItem | null = null;
  let pendingCharacter: { id: string; name: string } | null = null;

  const ensureContainer = () => {
    if (!curContainer) {
      curContainer = {
        id: nextPanelId("pg"),
        title:
          meta.format === "webtoon"
            ? `EPISODE ${containers.length + 1}`
            : `PAGE ${containers.length + 1}`,
        hook: "",
        panels: [],
      };
      containers.push(curContainer);
    }
    return curContainer;
  };

  const ensurePanel = () => {
    const c = ensureContainer();
    if (!curPanel) {
      curPanel = {
        id: nextPanelId("pn"),
        shot: "Medium",
        height: "standard",
        visual: "",
        lines: [],
        scrollGapAfter: null,
      };
      c.panels.push(curPanel);
    }
    return curPanel;
  };

  const flushPendingCharacter = () => {
    if (pendingCharacter) {
      const p = ensurePanel();
      if (pendingCharacter.name.trim()) {
        p.lines.push({
          id: pendingCharacter.id,
          kind: "dialogue",
          character: normalizeStoredCharacter(pendingCharacter.name),
          text: "",
        });
      }
      pendingCharacter = null;
    }
  };

  pmDoc.forEach((node) => {
    const type = node.type.name;
    const id = String(node.attrs.id || nextPanelId("pn"));
    const text = node.textContent;

    if (type === "script_title") {
      if (text.trim()) {
        title = text.trim();
      }
      return;
    }

    if (type === "page_heading") {
      flushPendingCharacter();
      curPanel = null;
      const num = containers.length + 1;
      const suffix = text.trim();
      const base = meta.format === "webtoon" ? `EPISODE ${num}` : `PAGE ${num}`;
      const fullTitle = suffix
        ? suffix.startsWith(":")
          ? `${base}${suffix}`
          : `${base} ${suffix}`
        : base;
      curContainer = {
        id,
        title: fullTitle,
        hook: "",
        panels: [],
      };
      containers.push(curContainer);
      return;
    }

    if (type === "hook") {
      flushPendingCharacter();
      const c = ensureContainer();
      c.hook = c.hook ? `${c.hook} ${text.trim()}`.trim() : text.trim();
      return;
    }

    if (type === "panel") {
      flushPendingCharacter();
      const c = ensureContainer();
      const fallbackShot = String(node.attrs.shot || "Medium");
      const height = (node.attrs.height as PanelHeight) || "standard";
      curPanel = {
        id,
        shot: inferShotFromVisual(text, fallbackShot),
        height,
        visual: text,
        lines: [],
        scrollGapAfter: null,
      };
      c.panels.push(curPanel);
      return;
    }

    if (type === "visual") {
      flushPendingCharacter();
      const p = ensurePanel();
      if (text.trim()) {
        p.visual = p.visual ? `${p.visual}\n${text}` : text;
      }
      return;
    }

    if (type === "character") {
      flushPendingCharacter();
      ensurePanel();
      pendingCharacter = { id, name: text.trim() };
      return;
    }

    if (type === "dialogue") {
      const p = ensurePanel();
      const charName = pendingCharacter?.name.trim()
        ? normalizeStoredCharacter(pendingCharacter.name)
        : (() => {
            for (let i = p.lines.length - 1; i >= 0; i--) {
              if (p.lines[i].kind === "dialogue" && p.lines[i].character) {
                return p.lines[i].character!;
              }
            }
            return "CHARACTER";
          })();
      pendingCharacter = null;
      p.lines.push({
        id,
        kind: "dialogue",
        character: charName,
        text,
      });
      return;
    }

    if (type === "caption") {
      flushPendingCharacter();
      const p = ensurePanel();
      p.lines.push({
        id,
        kind: "caption",
        text,
      });
      return;
    }

    if (type === "sfx") {
      flushPendingCharacter();
      const p = ensurePanel();
      p.lines.push({
        id,
        kind: "sfx",
        text,
      });
      return;
    }

    if (type === "scroll_cue") {
      flushPendingCharacter();
      const p = ensurePanel();
      const clean = text.trim().replace(/^\[|\]$/g, "").trim();
      p.scrollGapAfter = clean || "SCROLL PAUSE";
    }
  });

  flushPendingCharacter();

  if (containers.length === 0) {
    containers.push({
      id: nextPanelId("pg"),
      title: meta.format === "webtoon" ? "EPISODE 1" : "PAGE 1",
      hook: "",
      panels: [
        {
          id: nextPanelId("pn"),
          shot: "Wide",
          height: "standard",
          visual: "",
          lines: [],
          scrollGapAfter: null,
        },
      ],
    });
  } else {
    for (const c of containers) {
      if (c.panels.length === 0) {
        c.panels.push({
          id: nextPanelId("pn"),
          shot: "Medium",
          height: "standard",
          visual: "",
          lines: [],
          scrollGapAfter: null,
        });
      }
    }
  }

  return {
    format: meta.format,
    title,
    author: meta.author,
    issue_or_episode: meta.issue_or_episode,
    containers,
  };
}
