import { Mark, Node as PMNode } from "prosemirror-model";
import {
  DualColumnBlock,
  InlineRun,
  ScreenplayBlock,
  ScreenplayDoc,
  TitlePageEntry,
} from "../../types/luminis";
import { screenplaySchema } from "./schema";

let idSeq = 1;
export function newBlockId(prefix = "sb"): string {
  idSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSeq}`;
}

export interface ScreenplayMetaAnchors {
  beforeBlock: Record<string, ScreenplayBlock[]>;
  trailing: ScreenplayBlock[];
}

export function extractScreenplayMeta(doc: ScreenplayDoc): {
  printable: ScreenplayBlock[];
  anchors: ScreenplayMetaAnchors;
} {
  const printable: ScreenplayBlock[] = [];
  const beforeBlock: Record<string, ScreenplayBlock[]> = {};
  let pending: ScreenplayBlock[] = [];

  for (const b of doc.blocks) {
    if (b.type === "section" || b.type === "synopsis" || b.type === "boneyard") {
      pending.push(b);
    } else {
      if (pending.length > 0 && b.id) {
        beforeBlock[b.id] = pending;
        pending = [];
      }
      printable.push(b);
    }
  }

  return {
    printable,
    anchors: { beforeBlock, trailing: pending },
  };
}

export function inlineRunsToPM(runs: InlineRun[]): PMNode[] {
  const nodes: PMNode[] = [];
  for (const r of runs) {
    if (r.kind === "note") {
      nodes.push(
        screenplaySchema.nodes.inline_note.create({
          noteId: newBlockId("nt"),
          noteText: r.text,
        })
      );
    } else if (r.text.length > 0) {
      const marks: Mark[] = [];
      if (r.bold) marks.push(screenplaySchema.marks.bold.create());
      if (r.italic) marks.push(screenplaySchema.marks.italic.create());
      if (r.underline) marks.push(screenplaySchema.marks.underline.create());
      nodes.push(screenplaySchema.text(r.text, marks));
    }
  }
  return nodes;
}

export function pmNodeToInlineRuns(node: PMNode): InlineRun[] {
  const runs: InlineRun[] = [];

  node.forEach((child) => {
    if (child.type === screenplaySchema.nodes.inline_note) {
      runs.push({
        kind: "note",
        text: String(child.attrs.noteText || ""),
      });
      return;
    }
    if (!child.isText || !child.text) return;

    const bold = child.marks.some((m) => m.type === screenplaySchema.marks.bold);
    const italic = child.marks.some((m) => m.type === screenplaySchema.marks.italic);
    const underline = child.marks.some((m) => m.type === screenplaySchema.marks.underline);
    const prev = runs[runs.length - 1];
    if (
      prev &&
      prev.kind === "text" &&
      Boolean(prev.bold) === bold &&
      Boolean(prev.italic) === italic &&
      Boolean(prev.underline) === underline
    ) {
      prev.text += child.text;
    } else {
      runs.push({ kind: "text", text: child.text, bold, italic, underline });
    }
  });

  if (runs.length === 0) {
    runs.push({ kind: "text", text: "" });
  }
  return runs;
}

function splitCharacterLabel(raw: string): { name: string; extension: string | null } {
  const t = raw.trim();
  const paren = t.indexOf("(");
  if (paren > 0 && t.endsWith(")")) {
    const name = t.slice(0, paren).trim();
    const ext = t.slice(paren + 1, -1).trim();
    return { name, extension: ext || null };
  }
  return { name: t, extension: null };
}

function dualColToPM(col: DualColumnBlock[]): PMNode {
  const children: PMNode[] = [];
  for (const b of col) {
    if (b.type === "character") {
      const label = b.extension ? `${b.name} (${b.extension})` : b.name;
      children.push(
        screenplaySchema.nodes.character.create(
          { id: b.id || newBlockId("dc"), forced: Boolean(b.forced), dual: true },
          label ? [screenplaySchema.text(label)] : []
        )
      );
    } else if (b.type === "parenthetical") {
      children.push(
        screenplaySchema.nodes.parenthetical.create(
          { id: b.id || newBlockId("dp") },
          inlineRunsToPM(b.runs)
        )
      );
    } else {
      children.push(
        screenplaySchema.nodes.dialogue.create(
          { id: b.id || newBlockId("dd") },
          inlineRunsToPM(b.runs)
        )
      );
    }
  }
  if (children.length === 0) {
    children.push(screenplaySchema.nodes.dialogue.create({ id: newBlockId("dd") }));
  }
  return screenplaySchema.nodes.dual_column.create(null, children);
}

export function screenplayDocToPM(doc: ScreenplayDoc): PMNode {
  const { printable } = extractScreenplayMeta(doc);
  const nodes: PMNode[] = [];

  for (const b of printable) {
    const id = b.id || newBlockId();
    switch (b.type) {
      case "scene_heading":
        nodes.push(
          screenplaySchema.nodes.scene_heading.create(
            { id, sceneNumber: b.scene_number ?? null, forced: Boolean(b.forced) },
            inlineRunsToPM(b.runs)
          )
        );
        break;
      case "action":
        nodes.push(
          screenplaySchema.nodes.action.create(
            { id, forced: Boolean(b.forced) },
            inlineRunsToPM(b.runs)
          )
        );
        break;
      case "character": {
        const label = b.extension ? `${b.name} (${b.extension})` : b.name;
        nodes.push(
          screenplaySchema.nodes.character.create(
            { id, forced: Boolean(b.forced), dual: Boolean(b.dual) },
            label ? [screenplaySchema.text(label)] : []
          )
        );
        break;
      }
      case "parenthetical":
        nodes.push(
          screenplaySchema.nodes.parenthetical.create({ id }, inlineRunsToPM(b.runs))
        );
        break;
      case "dialogue":
        nodes.push(screenplaySchema.nodes.dialogue.create({ id }, inlineRunsToPM(b.runs)));
        break;
      case "dual_dialogue":
        nodes.push(
          screenplaySchema.nodes.dual_dialogue.create({ id }, [
            dualColToPM(b.left),
            dualColToPM(b.right),
          ])
        );
        break;
      case "transition":
        nodes.push(
          screenplaySchema.nodes.transition.create(
            { id, forced: Boolean(b.forced) },
            inlineRunsToPM(b.runs)
          )
        );
        break;
      case "centered":
        nodes.push(screenplaySchema.nodes.centered.create({ id }, inlineRunsToPM(b.runs)));
        break;
      case "lyric":
        nodes.push(screenplaySchema.nodes.lyric.create({ id }, inlineRunsToPM(b.runs)));
        break;
      case "page_break":
        nodes.push(screenplaySchema.nodes.page_break.create({ id }));
        break;
      case "boneyard":
        nodes.push(
          screenplaySchema.nodes.boneyard.create(
            { id },
            b.text ? [screenplaySchema.text(b.text)] : []
          )
        );
        break;
    }
  }

  if (nodes.length === 0) {
    nodes.push(screenplaySchema.nodes.action.create({ id: newBlockId() }));
  }
  return screenplaySchema.nodes.doc.create(null, nodes);
}

function pmDualColToBlocks(colNode: PMNode): DualColumnBlock[] {
  const res: DualColumnBlock[] = [];
  colNode.forEach((child) => {
    const id = String(child.attrs.id || newBlockId("dc"));
    if (child.type.name === "character") {
      const { name, extension } = splitCharacterLabel(child.textContent);
      res.push({
        type: "character",
        id,
        name,
        extension,
        forced: Boolean(child.attrs.forced),
      });
    } else if (child.type.name === "parenthetical") {
      res.push({ type: "parenthetical", id, runs: pmNodeToInlineRuns(child) });
    } else {
      res.push({ type: "dialogue", id, runs: pmNodeToInlineRuns(child) });
    }
  });
  return res;
}

export function pmToScreenplayDoc(
  pmDoc: PMNode,
  titlePage: TitlePageEntry[],
  anchors?: ScreenplayMetaAnchors
): ScreenplayDoc {
  const blocks: ScreenplayBlock[] = [];
  const usedIds = new Set<string>();
  const emittedAnchorKeys = new Set<string>();

  pmDoc.forEach((child) => {
    let id = String(child.attrs.id || "");
    if (!id || usedIds.has(id)) {
      id = newBlockId();
    }
    usedIds.add(id);

    if (anchors?.beforeBlock[id]) {
      emittedAnchorKeys.add(id);
      blocks.push(...anchors.beforeBlock[id]);
    }

    switch (child.type.name) {
      case "scene_heading":
        blocks.push({
          type: "scene_heading",
          id,
          runs: pmNodeToInlineRuns(child),
          scene_number: child.attrs.sceneNumber || null,
          forced: Boolean(child.attrs.forced),
        });
        break;
      case "action":
        blocks.push({
          type: "action",
          id,
          runs: pmNodeToInlineRuns(child),
          forced: Boolean(child.attrs.forced),
        });
        break;
      case "character": {
        const { name, extension } = splitCharacterLabel(child.textContent);
        blocks.push({
          type: "character",
          id,
          name,
          extension,
          forced: Boolean(child.attrs.forced),
          dual: Boolean(child.attrs.dual),
        });
        break;
      }
      case "parenthetical":
        blocks.push({
          type: "parenthetical",
          id,
          runs: pmNodeToInlineRuns(child),
        });
        break;
      case "dialogue":
        blocks.push({
          type: "dialogue",
          id,
          runs: pmNodeToInlineRuns(child),
        });
        break;
      case "dual_dialogue": {
        const leftNode = child.childCount > 0 ? child.child(0) : null;
        const rightNode = child.childCount > 1 ? child.child(1) : null;
        blocks.push({
          type: "dual_dialogue",
          id,
          left: leftNode ? pmDualColToBlocks(leftNode) : [],
          right: rightNode ? pmDualColToBlocks(rightNode) : [],
        });
        break;
      }
      case "transition":
        blocks.push({
          type: "transition",
          id,
          runs: pmNodeToInlineRuns(child),
          forced: Boolean(child.attrs.forced),
        });
        break;
      case "centered":
        blocks.push({
          type: "centered",
          id,
          runs: pmNodeToInlineRuns(child),
        });
        break;
      case "lyric":
        blocks.push({
          type: "lyric",
          id,
          runs: pmNodeToInlineRuns(child),
        });
        break;
      case "page_break":
        blocks.push({ type: "page_break", id });
        break;
      case "boneyard":
        blocks.push({ type: "boneyard", id, text: child.textContent });
        break;
    }
  });

  if (anchors) {
    // Keep any Act/Synopsis blocks whose original target block was deleted
    for (const [k, list] of Object.entries(anchors.beforeBlock)) {
      if (!emittedAnchorKeys.has(k)) {
        blocks.push(...list);
      }
    }
    blocks.push(...anchors.trailing);
  }

  return { title_page: titlePage, blocks };
}
