import { Mark, Node as PMNode } from "prosemirror-model";
import { InlineRun, NovelBlock, NovelDoc, NovelMetadata } from "../../types/luminis";
import { novelSchema } from "./schema";

let nSeq = 1;
export function newNovelId(): string {
  nSeq += 1;
  return `nb-${Date.now().toString(36)}-${nSeq}`;
}

function runsToPM(runs: InlineRun[]): PMNode[] {
  const nodes: PMNode[] = [];
  for (const r of runs) {
    if (r.kind === "note") {
      nodes.push(
        novelSchema.nodes.inline_note.create({
          noteId: newNovelId(),
          noteText: r.text,
        })
      );
    } else if (r.text.length > 0) {
      const marks: Mark[] = [];
      if (r.bold) marks.push(novelSchema.marks.bold.create());
      if (r.italic) marks.push(novelSchema.marks.italic.create());
      if (r.underline) marks.push(novelSchema.marks.underline.create());
      if (r.strike) marks.push(novelSchema.marks.strike.create());
      nodes.push(novelSchema.text(r.text, marks));
    }
  }
  return nodes;
}

function pmToRuns(node: PMNode): InlineRun[] {
  const runs: InlineRun[] = [];

  node.forEach((child) => {
    if (child.type === novelSchema.nodes.inline_note) {
      runs.push({
        kind: "note",
        text: String(child.attrs.noteText || ""),
      });
      return;
    }
    if (!child.isText || !child.text) return;
    const bold = child.marks.some((m) => m.type === novelSchema.marks.bold);
    const italic = child.marks.some((m) => m.type === novelSchema.marks.italic);
    const underline = child.marks.some((m) => m.type === novelSchema.marks.underline);
    const strike = child.marks.some((m) => m.type === novelSchema.marks.strike);
    const prev = runs[runs.length - 1];
    if (
      prev &&
      prev.kind === "text" &&
      Boolean(prev.bold) === bold &&
      Boolean(prev.italic) === italic &&
      Boolean(prev.underline) === underline &&
      Boolean(prev.strike) === strike
    ) {
      prev.text += child.text;
    } else {
      runs.push({ kind: "text", text: child.text, bold, italic, underline, strike });
    }
  });

  if (runs.length === 0) {
    runs.push({ kind: "text", text: "" });
  }
  return runs;
}

export function novelDocToPM(doc: NovelDoc): PMNode {
  const nodes: PMNode[] = [];
  for (const b of doc.blocks) {
    const id = b.id || newNovelId();
    switch (b.type) {
      case "chapter_heading":
        nodes.push(
          novelSchema.nodes.chapter_heading.create(
            { id, synopsis: b.synopsis ?? "" },
            b.text ? [novelSchema.text(b.text)] : []
          )
        );
        break;
      case "scene_heading":
        nodes.push(
          novelSchema.nodes.scene_heading.create(
            { id, synopsis: b.synopsis ?? "" },
            b.text ? [novelSchema.text(b.text)] : []
          )
        );
        break;
      case "scene_break":
        nodes.push(novelSchema.nodes.scene_break.create({ id }));
        break;
      case "paragraph":
        nodes.push(novelSchema.nodes.paragraph.create({ id }, runsToPM(b.runs)));
        break;
      case "block_quote":
        nodes.push(novelSchema.nodes.block_quote.create({ id }, runsToPM(b.runs)));
        break;
    }
  }
  if (nodes.length === 0) {
    nodes.push(novelSchema.nodes.paragraph.create({ id: newNovelId() }));
  }
  return novelSchema.nodes.doc.create(null, nodes);
}

export function pmToNovelDoc(
  pmDoc: PMNode,
  metadata: NovelMetadata,
  boneyardBlocks: Extract<NovelBlock, { type: "boneyard" }>[] = []
): NovelDoc {
  const blocks: NovelBlock[] = [];
  const usedIds = new Set<string>();

  pmDoc.forEach((child) => {
    let id = String(child.attrs.id || "");
    if (!id || usedIds.has(id)) {
      id = newNovelId();
    }
    usedIds.add(id);

    switch (child.type.name) {
      case "chapter_heading":
        blocks.push({
          type: "chapter_heading",
          id,
          text: child.textContent,
          synopsis: String(child.attrs.synopsis || "") || null,
        });
        break;
      case "scene_heading":
        blocks.push({
          type: "scene_heading",
          id,
          text: child.textContent,
          synopsis: String(child.attrs.synopsis || "") || null,
        });
        break;
      case "scene_break":
        blocks.push({ type: "scene_break", id });
        break;
      case "paragraph":
        blocks.push({ type: "paragraph", id, runs: pmToRuns(child) });
        break;
      case "block_quote":
        blocks.push({ type: "block_quote", id, runs: pmToRuns(child) });
        break;
    }
  });

  for (const by of boneyardBlocks) {
    blocks.push(by);
  }

  return { metadata, blocks };
}
