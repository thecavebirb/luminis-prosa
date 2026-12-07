import { toggleMark } from "prosemirror-commands";
import { InputRule, inputRules } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { NodeType } from "prosemirror-model";
import { Command, EditorState, TextSelection, Transaction } from "prosemirror-state";
import { newBlockId } from "./convert";
import { ScreenplayElementType, screenplaySchema } from "./schema";

export function setCurrentBlockType(
  targetType: ScreenplayElementType
): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    const nodeType = screenplaySchema.nodes[targetType];
    if (!nodeType) return false;
    // Only transform direct block or dual_column child
    const depth = $from.depth;
    if (depth < 1) return false;
    const pos = $from.before(depth);
    const curNode = state.doc.nodeAt(pos);
    if (!curNode) return false;
    if (curNode.type === nodeType) return true;
    // Inside dual_column only character/parenthetical/dialogue allowed
    if (
      $from.parent !== state.doc &&
      depth >= 2 &&
      $from.node(depth - 1).type === screenplaySchema.nodes.dual_column &&
      !["character", "parenthetical", "dialogue"].includes(targetType)
    ) {
      return false;
    }

    if (dispatch) {
      const attrs = { ...curNode.attrs, id: curNode.attrs.id || newBlockId() };
      const tr = state.tr.setNodeMarkup(pos, nodeType, attrs);
      dispatch(tr);
    }
    return true;
  };
}

function insertNextElement(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  nextType: NodeType,
  initialText = ""
): boolean {
  const { $from } = state.selection;
  const depth = $from.depth;
  if (depth < 1) return false;
  const blockEnd = $from.after(depth);
  if (dispatch) {
    const newNode = nextType.create(
      { id: newBlockId() },
      initialText ? [screenplaySchema.text(initialText)] : []
    );
    let tr = state.tr.insert(blockEnd, newNode);
    const caretPos = blockEnd + 1 + initialText.length;
    tr = tr.setSelection(TextSelection.create(tr.doc, caretPos)).scrollIntoView();
    dispatch(tr);
  }
  return true;
}

function handleEnter(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined
): boolean {
  const { $from, empty } = state.selection;
  if (!empty) return false;
  const parent = $from.parent;
  const curName = parent.type.name;
  const isAtEnd = $from.parentOffset === parent.content.size;
  const isEmpty = parent.content.size === 0;
  const inDual =
    $from.depth >= 2 &&
    $from.node($from.depth - 1).type === screenplaySchema.nodes.dual_column;

  // Enter on empty Dialogue / Parenthetical exits to Action (unless inside dual column)
  if (isEmpty && !inDual) {
    if (curName === "dialogue" || curName === "parenthetical") {
      return setCurrentBlockType("action")(state, dispatch);
    }
    if (curName === "character") {
      return setCurrentBlockType("action")(state, dispatch);
    }
  }

  if (!isAtEnd) {
    // Split current block keeping same type (with a fresh id on the second half)
    if (dispatch) {
      const pos = $from.pos;
      let tr = state.tr.split(pos, 1, [
        { type: parent.type, attrs: { ...parent.attrs, id: newBlockId() } },
      ]);
      dispatch(tr.scrollIntoView());
    }
    return true;
  }

  // At end of block: Final Draft transition rules
  if (curName === "scene_heading" || curName === "transition") {
    return insertNextElement(state, dispatch, screenplaySchema.nodes.action);
  }
  if (curName === "character") {
    return insertNextElement(state, dispatch, screenplaySchema.nodes.dialogue);
  }
  if (curName === "parenthetical") {
    return insertNextElement(state, dispatch, screenplaySchema.nodes.dialogue);
  }
  if (curName === "dialogue") {
    return insertNextElement(
      state,
      dispatch,
      inDual ? screenplaySchema.nodes.dialogue : screenplaySchema.nodes.action
    );
  }
  return insertNextElement(state, dispatch, screenplaySchema.nodes.action);
}

function handleTab(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined
): boolean {
  const { $from } = state.selection;
  const curName = $from.parent.type.name;
  const isEmpty = $from.parent.content.size === 0;
  const inDual =
    $from.depth >= 2 &&
    $from.node($from.depth - 1).type === screenplaySchema.nodes.dual_column;

  if (inDual) {
    if (curName === "dialogue") return setCurrentBlockType("parenthetical")(state, dispatch);
    if (curName === "parenthetical") return setCurrentBlockType("character")(state, dispatch);
    return setCurrentBlockType("dialogue")(state, dispatch);
  }

  if (curName === "action") {
    return setCurrentBlockType("character")(state, dispatch);
  }
  if (curName === "character") {
    if (isEmpty) return setCurrentBlockType("transition")(state, dispatch);
    return insertNextElement(state, dispatch, screenplaySchema.nodes.parenthetical, "()");
  }
  if (curName === "dialogue") {
    return setCurrentBlockType("parenthetical")(state, dispatch);
  }
  if (curName === "parenthetical") {
    return setCurrentBlockType("dialogue")(state, dispatch);
  }
  if (curName === "transition") {
    return setCurrentBlockType("scene_heading")(state, dispatch);
  }
  if (curName === "scene_heading") {
    return setCurrentBlockType("action")(state, dispatch);
  }
  return setCurrentBlockType("action")(state, dispatch);
}

export function toggleDualDialogueCommand(): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if ($from.depth >= 2 && $from.node($from.depth - 1).type === screenplaySchema.nodes.dual_column) {
      // Unwrap dual dialogue back into sequential blocks
      const dualPos = $from.before($from.depth - 1);
      const dualNode = state.doc.nodeAt(dualPos);
      if (!dualNode) return false;
      if (dispatch) {
        const flat: any[] = [];
        dualNode.forEach((col) => {
          col.forEach((blk) => {
            flat.push(
              blk.type.create(
                { ...blk.attrs, id: blk.attrs.id || newBlockId(), dual: false },
                blk.content
              )
            );
          });
        });
        const tr = state.tr.replaceWith(dualPos, dualPos + dualNode.nodeSize, flat);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }

    // Find current speech group (Character + Parenthetical/Dialogue) and previous speech group
    const topIdx = $from.index(0);
    const doc = state.doc;

    const findSpeechBounds = (idx: number): [number, number] | null => {
      if (idx < 0 || idx >= doc.childCount) return null;
      let start = idx;
      while (
        start > 0 &&
        ["dialogue", "parenthetical"].includes(doc.child(start).type.name)
      ) {
        start -= 1;
      }
      if (doc.child(start).type.name !== "character") return null;
      let end = start + 1;
      while (
        end < doc.childCount &&
        ["dialogue", "parenthetical"].includes(doc.child(end).type.name)
      ) {
        end += 1;
      }
      return [start, end];
    };

    const curBounds = findSpeechBounds(topIdx);
    if (!curBounds) return false;
    const prevBounds = findSpeechBounds(curBounds[0] - 1);
    if (!prevBounds) return false;

    if (dispatch) {
      let posStart = 0;
      for (let i = 0; i < prevBounds[0]; i++) posStart += doc.child(i).nodeSize;
      let posEnd = posStart;
      const leftNodes: any[] = [];
      const rightNodes: any[] = [];
      for (let i = prevBounds[0]; i < prevBounds[1]; i++) {
        const n = doc.child(i);
        posEnd += n.nodeSize;
        leftNodes.push(n);
      }
      for (let i = curBounds[0]; i < curBounds[1]; i++) {
        const n = doc.child(i);
        posEnd += n.nodeSize;
        rightNodes.push(n);
      }
      const dualNode = screenplaySchema.nodes.dual_dialogue.create(
        { id: newBlockId("dual") },
        [
          screenplaySchema.nodes.dual_column.create(null, leftNodes),
          screenplaySchema.nodes.dual_column.create(null, rightNodes),
        ]
      );
      const tr = state.tr.replaceWith(posStart, posEnd, dualNode);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

export function insertInlineNoteCommand(noteText: string): Command {
  return (state, dispatch) => {
    const text = noteText.trim();
    if (!text) return false;
    if (dispatch) {
      const node = screenplaySchema.nodes.inline_note.create({
        noteId: newBlockId("nt"),
        noteText: text,
      });
      const tr = state.tr.replaceSelectionWith(node, false);
      dispatch(tr);
    }
    return true;
  };
}

export function createScreenplayKeymap() {
  return keymap({
    Enter: handleEnter,
    Tab: handleTab,
    "Mod-1": setCurrentBlockType("scene_heading"),
    "Mod-2": setCurrentBlockType("action"),
    "Mod-3": setCurrentBlockType("character"),
    "Mod-4": setCurrentBlockType("parenthetical"),
    "Mod-5": setCurrentBlockType("dialogue"),
    "Mod-6": setCurrentBlockType("transition"),
    "Mod-7": setCurrentBlockType("centered"),
    "Mod-8": setCurrentBlockType("lyric"),
    "Mod-Shift-d": toggleDualDialogueCommand(),
    "Mod-Shift-D": toggleDualDialogueCommand(),
    "Mod-b": toggleMark(screenplaySchema.marks.bold),
    "Mod-i": toggleMark(screenplaySchema.marks.italic),
    "Mod-u": toggleMark(screenplaySchema.marks.underline),
  });
}

export function createScreenplayInputRules() {
  const slugRule = new InputRule(
    /^(INT\.\/EXT\.|INT\/EXT\.|I\/E\.|INT\.|EXT\.|EST\.)\s$/i,
    (state, match, start, end) => {
      const $pos = state.doc.resolve(start);
      if ($pos.parent.type !== screenplaySchema.nodes.action) return null;
      const blockPos = $pos.before($pos.depth);
      const upper = match[0].toUpperCase();
      return state.tr
        .setNodeMarkup(blockPos, screenplaySchema.nodes.scene_heading, {
          ...$pos.parent.attrs,
          id: $pos.parent.attrs.id || newBlockId(),
        })
        .insertText(upper, start, end);
    }
  );

  const parenRule = new InputRule(/^\($/, (state, _match, start, end) => {
    const $pos = state.doc.resolve(start);
    if ($pos.parent.type !== screenplaySchema.nodes.dialogue) return null;
    if ($pos.parentOffset !== 1) return null;
    const blockPos = $pos.before($pos.depth);
    const tr = state.tr
      .setNodeMarkup(blockPos, screenplaySchema.nodes.parenthetical, {
        ...$pos.parent.attrs,
      })
      .insertText("()", start, end);
    return tr.setSelection(TextSelection.create(tr.doc, start + 1));
  });

  return inputRules({ rules: [slugRule, parenRule] });
}
