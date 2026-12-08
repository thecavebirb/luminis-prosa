import { AttributeSpec, NodeSpec, Schema } from "prosemirror-model";

function makePanelBlockSpec(
  cssClass: string,
  extraAttrs?: Record<string, AttributeSpec>,
  defaultId = ""
): NodeSpec {
  return {
    group: "block",
    content: "inline*",
    attrs: {
      id: { default: defaultId },
      ...extraAttrs,
    },
    toDOM(node) {
      return [
        "div",
        {
          class: `pn-node ${cssClass}`,
          "data-block-id": String(node.attrs.id || defaultId),
        },
        0,
      ];
    },
    parseDOM: [{ tag: `div.${cssClass}` }],
  };
}

export const panelSchema = new Schema({
  nodes: {
    doc: {
      content: "block+",
    },
    script_title: makePanelBlockSpec("pn-script-title", undefined, "pn-script-title"),
    page_heading: makePanelBlockSpec("pn-page-heading"),
    hook: makePanelBlockSpec("pn-hook"),
    panel: makePanelBlockSpec("pn-panel", {
      shot: { default: "Medium" },
      height: { default: "standard" },
    }),
    visual: makePanelBlockSpec("pn-visual"),
    character: makePanelBlockSpec("pn-character"),
    dialogue: makePanelBlockSpec("pn-dialogue"),
    caption: makePanelBlockSpec("pn-caption"),
    sfx: makePanelBlockSpec("pn-sfx"),
    scroll_cue: makePanelBlockSpec("pn-scroll-cue"),
    text: {
      group: "inline",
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
