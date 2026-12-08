import { toggleMark } from "prosemirror-commands";
import { InputRule, inputRules } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { Command, EditorState, TextSelection, Transaction } from "prosemirror-state";
import { newNovelId } from "./convert";
import { NovelElementType, novelSchema } from "./schema";

export function setNovelBlockType(targetType: NovelElementType): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if ($from.depth < 1) return false;
    const pos = $from.before(1);
    const node = state.doc.nodeAt(pos);
    const nt = novelSchema.nodes[targetType];
    if (!node || !nt) return false;
    if (dispatch) {
      dispatch(
        state.tr.setNodeMarkup(pos, nt, {
          ...node.attrs,
          id: node.attrs.id || newNovelId(),
        })
      );
    }
    return true;
  };
}

export function insertNovelSceneBreak(): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if ($from.depth < 1) return false;
    const after = $from.after(1);
    if (dispatch) {
      const br = novelSchema.nodes.scene_break.create({ id: newNovelId() });
      const para = novelSchema.nodes.paragraph.create({ id: newNovelId() });
      let tr = state.tr.insert(after, [br, para]);
      tr = tr.setSelection(TextSelection.create(tr.doc, after + 2)).scrollIntoView();
      dispatch(tr);
    }
    return true;
  };
}

export function insertNovelInlineNote(noteText: string): Command {
  return (state, dispatch) => {
    const text = noteText.trim();
    if (!text) return false;
    if (dispatch) {
      const node = novelSchema.nodes.inline_note.create({
        noteId: newNovelId(),
        noteText: text,
      });
      dispatch(state.tr.replaceSelectionWith(node, false));
    }
    return true;
  };
}

function handleNovelEnter(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined
): boolean {
  const { $from, empty } = state.selection;
  if (!empty) return false;
  const parent = $from.parent;
  const isAtEnd = $from.parentOffset === parent.content.size;

  if (
    isAtEnd &&
    (parent.type === novelSchema.nodes.chapter_heading ||
      parent.type === novelSchema.nodes.scene_heading)
  ) {
    if (dispatch) {
      const after = $from.after(1);
      const para = novelSchema.nodes.paragraph.create({ id: newNovelId() });
      let tr = state.tr.insert(after, para);
      tr = tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
      dispatch(tr);
    }
    return true;
  }

  if (dispatch) {
    const tr = state.tr.split($from.pos, 1, [
      { type: parent.type, attrs: { ...parent.attrs, id: newNovelId() } },
    ]);
    dispatch(tr.scrollIntoView());
  }
  return true;
}

export function createNovelKeymap() {
  return keymap({
    Enter: handleNovelEnter,
    "Mod-1": setNovelBlockType("chapter_heading"),
    "Mod-2": setNovelBlockType("scene_heading"),
    "Mod-3": setNovelBlockType("paragraph"),
    "Mod-4": setNovelBlockType("block_quote"),
    "Mod-Shift-b": insertNovelSceneBreak(),
    "Mod-Shift-B": insertNovelSceneBreak(),
    "Mod-b": toggleMark(novelSchema.marks.bold),
    "Mod-i": toggleMark(novelSchema.marks.italic),
    "Mod-u": toggleMark(novelSchema.marks.underline),
  });
}

export function createNovelInputRules() {
  const emDash = new InputRule(/--$/, (state, _m, start, end) =>
    state.tr.insertText("—", start, end)
  );
  const ellipsis = new InputRule(/\.\.\.$/, (state, _m, start, end) =>
    state.tr.insertText("…", start, end)
  );
  const chapterRule = new InputRule(/^#\s$/, (state, _m, start, end) => {
    const $pos = state.doc.resolve(start);
    if ($pos.parent.type !== novelSchema.nodes.paragraph) return null;
    const pos = $pos.before(1);
    return state.tr
      .delete(start, end)
      .setNodeMarkup(pos, novelSchema.nodes.chapter_heading, {
        ...$pos.parent.attrs,
        synopsis: "",
      });
  });
  const sceneRule = new InputRule(/^##\s$/, (state, _m, start, end) => {
    const $pos = state.doc.resolve(start);
    if ($pos.parent.type !== novelSchema.nodes.paragraph) return null;
    const pos = $pos.before(1);
    return state.tr
      .delete(start, end)
      .setNodeMarkup(pos, novelSchema.nodes.scene_heading, {
        ...$pos.parent.attrs,
        synopsis: "",
      });
  });
  const breakRule = new InputRule(/^\*\*\*$/, (state, _m, start) => {
    const $pos = state.doc.resolve(start);
    if ($pos.parent.type !== novelSchema.nodes.paragraph) return null;
    const pos = $pos.before(1);
    const node = state.doc.nodeAt(pos);
    if (!node) return null;
    const br = novelSchema.nodes.scene_break.create({ id: newNovelId() });
    const para = novelSchema.nodes.paragraph.create({ id: newNovelId() });
    const tr = state.tr.replaceWith(pos, pos + node.nodeSize, [br, para]);
    return tr.setSelection(TextSelection.create(tr.doc, pos + 2));
  });

  return inputRules({
    rules: [emDash, ellipsis, chapterRule, sceneRule, breakRule],
  });
}
