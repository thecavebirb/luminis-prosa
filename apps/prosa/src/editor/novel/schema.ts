import { Schema } from "prosemirror-model";

export const novelSchema = new Schema({
  nodes: {
    doc: {
      content: "block+",
    },
    chapter_heading: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        synopsis: { default: "" },
      },
      toDOM(node) {
        return [
          "h1",
          {
            class: "nv-chapter-heading",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "h1.nv-chapter-heading" }],
    },
    scene_heading: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        synopsis: { default: "" },
      },
      toDOM(node) {
        return [
          "h2",
          {
            class: "nv-scene-heading",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "h2.nv-scene-heading" }],
    },
    scene_break: {
      group: "block",
      atom: true,
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "nv-scene-break",
            "data-block-id": String(node.attrs.id || ""),
          },
          "* * *",
        ];
      },
      parseDOM: [{ tag: "div.nv-scene-break" }],
    },
    paragraph: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "p",
          {
            class: "nv-paragraph",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "p.nv-paragraph" }, { tag: "p" }],
    },
    block_quote: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "blockquote",
          {
            class: "nv-blockquote",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "blockquote.nv-blockquote" }, { tag: "blockquote" }],
    },
    inline_note: {
      group: "inline",
      inline: true,
      atom: true,
      selectable: true,
      attrs: {
        noteId: { default: "" },
        noteText: { default: "" },
      },
      toDOM(node) {
        const txt = String(node.attrs.noteText || "");
        return [
          "span",
          {
            class: "luminis-note-btn",
            role: "button",
            tabindex: "-1",
            contenteditable: "false",
            "data-note-id": String(node.attrs.noteId || ""),
            "data-note-text": txt,
            title: txt || "Open note",
            "aria-label": txt ? `Note: ${txt}` : "Open note",
          },
        ];
      },
      parseDOM: [
        {
          tag: "span.luminis-note-btn",
          getAttrs: (el) => ({
            noteId: (el as HTMLElement).getAttribute("data-note-id") || "",
            noteText: (el as HTMLElement).getAttribute("data-note-text") || "",
          }),
        },
      ],
    },
    text: {
      group: "inline",
    },
  },
  marks: {
    bold: {
      toDOM: () => ["strong", 0],
      parseDOM: [{ tag: "strong" }, { tag: "b" }],
    },
    italic: {
      toDOM: () => ["em", 0],
      parseDOM: [{ tag: "em" }, { tag: "i" }],
    },
    underline: {
      toDOM: () => ["u", 0],
      parseDOM: [{ tag: "u" }],
    },
    strike: {
      toDOM: () => ["s", 0],
      parseDOM: [{ tag: "s" }, { tag: "del" }],
    },
  },
});

export type NovelElementType =
  | "chapter_heading"
  | "scene_heading"
  | "paragraph"
  | "block_quote";

export const NOVEL_ELEMENT_LABELS: Record<NovelElementType, string> = {
  chapter_heading: "Chapter Heading",
  scene_heading: "Scene Heading",
  paragraph: "Body Paragraph",
  block_quote: "Block Quote",
};
