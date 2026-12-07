import { Schema } from "prosemirror-model";

export const screenplaySchema = new Schema({
  nodes: {
    doc: {
      content: "block+",
    },
    scene_heading: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        sceneNumber: { default: null },
        forced: { default: false },
      },
      toDOM(node) {
        const domAttrs: Record<string, string> = {
          class: "sp-node sp-scene-heading",
          "data-block-id": String(node.attrs.id || ""),
        };
        if (node.attrs.sceneNumber) {
          domAttrs["data-scene-number"] = String(node.attrs.sceneNumber);
        }
        return ["div", domAttrs, 0];
      },
      parseDOM: [{ tag: "div.sp-scene-heading" }],
    },
    action: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        forced: { default: false },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-action",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-action" }],
    },
    character: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        forced: { default: false },
        dual: { default: false },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-character",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-character" }],
    },
    parenthetical: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-parenthetical",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-parenthetical" }],
    },
    dialogue: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-dialogue",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-dialogue" }],
    },
    dual_column: {
      content: "(character | parenthetical | dialogue)+",
      toDOM() {
        return ["div", { class: "sp-dual-column" }, 0];
      },
      parseDOM: [{ tag: "div.sp-dual-column" }],
    },
    dual_dialogue: {
      group: "block",
      content: "dual_column dual_column",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-dual-dialogue",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-dual-dialogue" }],
    },
    transition: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" }, forced: { default: false } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-transition",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-transition" }],
    },
    centered: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-centered",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-centered" }],
    },
    lyric: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-lyric",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-lyric" }],
    },
    page_break: {
      group: "block",
      atom: true,
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-explicit-page-break",
            "data-block-id": String(node.attrs.id || ""),
          },
        ];
      },
      parseDOM: [{ tag: "div.sp-explicit-page-break" }],
    },
    boneyard: {
      group: "block",
      content: "inline*",
      attrs: { id: { default: "" } },
      toDOM(node) {
        return [
          "div",
          {
            class: "sp-node sp-boneyard",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.sp-boneyard" }],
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
  },
});

export type ScreenplayElementType =
  | "scene_heading"
  | "action"
  | "character"
  | "parenthetical"
  | "dialogue"
  | "transition"
  | "centered"
  | "lyric"
  | "boneyard";

export const SCREENPLAY_ELEMENT_LABELS: Record<ScreenplayElementType, string> = {
  scene_heading: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
  centered: "Centered",
  lyric: "Lyric",
  boneyard: "Boneyard",
};
