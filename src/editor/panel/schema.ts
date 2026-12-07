import { Schema } from "prosemirror-model";

export const panelSchema = new Schema({
  nodes: {
    doc: {
      content: "block+",
    },
    script_title: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "pn-script-title" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-script-title",
            "data-block-id": String(node.attrs.id || "pn-script-title"),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-script-title" }],
    },
    page_heading: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-page-heading",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-page-heading" }],
    },
    hook: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-hook",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-hook" }],
    },
    panel: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
        shot: { default: "Medium" },
        height: { default: "standard" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-panel",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-panel" }],
    },
    visual: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-visual",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-visual" }],
    },
    character: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-character",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-character" }],
    },
    dialogue: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-dialogue",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-dialogue" }],
    },
    caption: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-caption",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-caption" }],
    },
    sfx: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-sfx",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-sfx" }],
    },
    scroll_cue: {
      group: "block",
      content: "inline*",
      attrs: {
        id: { default: "" },
      },
      toDOM(node) {
        return [
          "div",
          {
            class: "pn-node pn-scroll-cue",
            "data-block-id": String(node.attrs.id || ""),
          },
          0,
        ];
      },
      parseDOM: [{ tag: "div.pn-scroll-cue" }],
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

export type PanelElementType =
  | "script_title"
  | "page_heading"
  | "panel"
  | "character"
  | "dialogue"
  | "caption"
  | "sfx"
  | "visual"
  | "scroll_cue"
  | "hook";

export const PANEL_ELEMENT_LABELS: Record<PanelElementType, string> = {
  script_title: "Script Title",
  page_heading: "Page / Episode",
  panel: "Panel",
  character: "Character",
  dialogue: "Dialogue",
  caption: "Caption",
  sfx: "SFX",
  visual: "Visual (Cont.)",
  scroll_cue: "Scroll Cue",
  hook: "Episode Hook",
};
