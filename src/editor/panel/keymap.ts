import { InputRule, inputRules } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { NodeType } from "prosemirror-model";
import { Command, EditorState, TextSelection, Transaction } from "prosemirror-state";
import { PanelFormat } from "../../types/luminis";
import { formatPorterCharacterCue } from "./formatters";
import { nextPanelId } from "./panelSerializer";
import { PanelElementType, panelSchema } from "./schema";

export function setCurrentPanelBlockType(targetType: PanelElementType): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    const nodeType = panelSchema.nodes[targetType];
    if (!nodeType || $from.depth < 1) return false;
    const pos = $from.before($from.depth);
    const curNode = state.doc.nodeAt(pos);
    if (!curNode) return false;
    if (curNode.type === nodeType) return true;
    if (dispatch) {
      const attrs = { ...curNode.attrs, id: curNode.attrs.id || nextPanelId("pn") };
      dispatch(state.tr.setNodeMarkup(pos, nodeType, attrs));
    }
    return true;
  };
}

function insertNextPanelElement(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  nextType: NodeType,
  initialText = ""
): boolean {
  const { $from } = state.selection;
  if ($from.depth < 1) return false;
  const blockEnd = $from.after($from.depth);
  if (dispatch) {
    const newNode = nextType.create(
      { id: nextPanelId("pn") },
      initialText ? [panelSchema.text(initialText)] : []
    );
    let tr = state.tr.insert(blockEnd, newNode);
    const caretPos = blockEnd + 1 + initialText.length;
    tr = tr.setSelection(TextSelection.create(tr.doc, caretPos)).scrollIntoView();
    dispatch(tr);
  }
  return true;
}

const RESET_TO_PANEL_ON_EMPTY = new Set<PanelElementType>([
  "dialogue",
  "character",
  "caption",
  "sfx",
  "visual",
  "scroll_cue",
  "hook",
]);

function handleEnter(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const { $from, empty } = state.selection;
  if (!empty) return false;
  const parent = $from.parent;
  const curName = parent.type.name as PanelElementType;
  const isAtEnd = $from.parentOffset === parent.content.size;
  const isEmpty = parent.content.size === 0;

  if (isEmpty && RESET_TO_PANEL_ON_EMPTY.has(curName)) {
    return setCurrentPanelBlockType("panel")(state, dispatch);
  }

  if (!isAtEnd) {
    if (dispatch) {
      const tr = state.tr.split($from.pos, 1, [
        { type: parent.type, attrs: { ...parent.attrs, id: nextPanelId("pn") } },
      ]);
      dispatch(tr.scrollIntoView());
    }
    return true;
  }

  if (curName === "script_title") {
    return insertNextPanelElement(state, dispatch, panelSchema.nodes.page_heading);
  }

  if (curName === "page_heading" || curName === "hook") {
    return insertNextPanelElement(state, dispatch, panelSchema.nodes.panel);
  }

  // Character cue -> auto-format "MAN" -> "MAN:" / "MAN (weak)" -> "MAN: (weak)" and advance to Dialogue
  if (curName === "character") {
    if (dispatch) {
      const blockStart = $from.start($from.depth);
      const blockEndContent = $from.end($from.depth);
      const formatted = formatPorterCharacterCue(parent.textContent);
      let tr = state.tr;
      if (formatted !== parent.textContent) {
        tr = tr.insertText(formatted, blockStart, blockEndContent);
      }
      const afterBlock = tr.mapping.map($from.after($from.depth));
      const newNode = panelSchema.nodes.dialogue.create({ id: nextPanelId("ln") });
      tr = tr.insert(afterBlock, newNode);
      tr = tr
        .setSelection(TextSelection.create(tr.doc, afterBlock + 1))
        .scrollIntoView();
      dispatch(tr);
    }
    return true;
  }

  return insertNextPanelElement(state, dispatch, panelSchema.nodes.panel);
}

function getTabCycle(format: PanelFormat): PanelElementType[] {
  return format === "webtoon"
    ? [
        "panel",
        "character",
        "caption",
        "sfx",
        "dialogue",
        "scroll_cue",
        "page_heading",
        "visual",
      ]
    : [
        "panel",
        "character",
        "caption",
        "sfx",
        "dialogue",
        "page_heading",
        "visual",
      ];
}

function handleTabCycle(
  getFormat: () => PanelFormat,
  delta: 1 | -1
): (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean {
  return (state, dispatch) => {
    const { $from } = state.selection;
    const curName = $from.parent.type.name as PanelElementType;
    const ring = getTabCycle(getFormat());
    const idx = ring.indexOf(curName);
    const nextIdx = idx < 0 ? 0 : (idx + delta + ring.length) % ring.length;
    return setCurrentPanelBlockType(ring[nextIdx])(state, dispatch);
  };
}

export function createPanelKeymap(getFormat: () => PanelFormat) {
  return keymap({
    Enter: handleEnter,
    Tab: handleTabCycle(getFormat, 1),
    "Shift-Tab": handleTabCycle(getFormat, -1),
    "Mod-1": setCurrentPanelBlockType("page_heading"),
    "Mod-2": setCurrentPanelBlockType("panel"),
    "Mod-3": setCurrentPanelBlockType("character"),
    "Mod-4": setCurrentPanelBlockType("dialogue"),
    "Mod-5": setCurrentPanelBlockType("caption"),
    "Mod-6": setCurrentPanelBlockType("sfx"),
    "Mod-7": setCurrentPanelBlockType("visual"),
    "Mod-8": setCurrentPanelBlockType("scroll_cue"),
    "Mod-9": setCurrentPanelBlockType("hook"),
    "Mod-0": setCurrentPanelBlockType("script_title"),
  });
}

function panelBlockRule(pattern: RegExp, target: PanelElementType, idPrefix: string): InputRule {
  return new InputRule(pattern, (state, _match, start, end) => {
    const { $from } = state.selection;
    if ($from.parent.type.name !== "panel" && $from.parent.type.name !== "visual") {
      return null;
    }
    const pos = $from.before($from.depth);
    return state.tr.delete(start, end).setNodeMarkup(pos, panelSchema.nodes[target], {
      id: $from.parent.attrs.id || nextPanelId(idPrefix),
    });
  });
}

export function createPanelInputRules() {
  return inputRules({
    rules: [
      panelBlockRule(/^(PAGE|EPISODE)(?:\s+\d+)?\s$/i, "page_heading", "pg"),
      panelBlockRule(/^CAPTION:\s$/i, "caption", "ln"),
      panelBlockRule(/^SFX:\s$/i, "sfx", "ln"),
      panelBlockRule(/^HOOK:\s$/i, "hook", "hk"),
    ],
  });
}
