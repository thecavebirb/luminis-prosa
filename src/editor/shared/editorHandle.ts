import { MutableRefObject } from "react";
import { toggleMark } from "prosemirror-commands";
import { redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  replaceAllMatches,
  replaceCurrentMatch,
  setSearchQuery,
  stepSearchMatch,
} from "./searchPlugin";

export type InlineMarkName = "bold" | "italic" | "underline" | "strike";

export interface EditorFormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  canUndo: boolean;
  canRedo: boolean;
  inDualDialogue: boolean;
}

export const EMPTY_FORMAT_STATE: EditorFormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  canUndo: false,
  canRedo: false,
  inDualDialogue: false,
};

function isMarkActive(state: EditorState, markName: InlineMarkName): boolean {
  const markType = state.schema.marks[markName];
  if (!markType) return false;
  const { from, $from, to, empty } = state.selection;
  if (empty) {
    return Boolean(markType.isInSet(state.storedMarks || $from.marks()));
  }
  return state.doc.rangeHasMark(from, to, markType);
}

export function getEditorFormatState(state: EditorState): EditorFormatState {
  const { $from } = state.selection;
  const dualCol = state.schema.nodes.dual_column;
  const inDualDialogue = Boolean(
    dualCol && $from.depth >= 2 && $from.node($from.depth - 1).type === dualCol
  );
  return {
    bold: isMarkActive(state, "bold"),
    italic: isMarkActive(state, "italic"),
    underline: isMarkActive(state, "underline"),
    strike: isMarkActive(state, "strike"),
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
    inDualDialogue,
  };
}

export interface CommonEditorHandle {
  undo: () => void;
  redo: () => void;
  toggleInlineMark: (mark: InlineMarkName) => void;
  cutSelectionToText: () => string;
  insertPlainText: (text: string) => void;
  jumpToBlockId: (blockId: string) => void;
  setSearch: (query: string, caseSensitive: boolean) => void;
  stepSearch: (delta: number) => void;
  replaceOne: (replacement: string) => void;
  replaceAll: (replacement: string) => void;
  focus: () => void;
}

export function buildCommonEditorHandle(
  viewRef: MutableRefObject<EditorView | null>
): CommonEditorHandle {
  return {
    undo() {
      const view = viewRef.current;
      if (!view) return;
      undo(view.state, view.dispatch);
      view.focus();
    },
    redo() {
      const view = viewRef.current;
      if (!view) return;
      redo(view.state, view.dispatch);
      view.focus();
    },
    toggleInlineMark(mark) {
      const view = viewRef.current;
      if (!view) return;
      const markType = view.state.schema.marks[mark];
      if (!markType) return;
      toggleMark(markType)(view.state, view.dispatch);
      view.focus();
    },
    cutSelectionToText() {
      const view = viewRef.current;
      if (!view) return "";
      const { from, to, empty } = view.state.selection;
      if (empty) return "";
      const text = view.state.doc.textBetween(from, to, "\n\n").trim();
      if (!text) return "";
      view.dispatch(view.state.tr.deleteSelection().scrollIntoView());
      view.focus();
      return text;
    },
    insertPlainText(text) {
      const view = viewRef.current;
      if (!view || !text) return;
      view.dispatch(view.state.tr.insertText(text).scrollIntoView());
      view.focus();
    },
    jumpToBlockId(blockId) {
      const view = viewRef.current;
      if (!view) return;
      let targetPos: number | null = null;
      view.state.doc.descendants((node, pos) => {
        if (targetPos !== null) return false;
        if (String(node.attrs.id || "") === blockId) {
          targetPos = pos + 1;
          return false;
        }
      });
      if (targetPos !== null) {
        const safePos = Math.min(targetPos, view.state.doc.content.size);
        const tr = view.state.tr
          .setSelection(TextSelection.near(view.state.doc.resolve(safePos)))
          .scrollIntoView();
        view.dispatch(tr);
        view.focus();
      }
    },
    setSearch(query, caseSensitive) {
      const view = viewRef.current;
      if (view) setSearchQuery(view, query, caseSensitive);
    },
    stepSearch(delta) {
      const view = viewRef.current;
      if (view) stepSearchMatch(view, delta);
    },
    replaceOne(replacement) {
      const view = viewRef.current;
      if (view) replaceCurrentMatch(view, replacement);
    },
    replaceAll(replacement) {
      const view = viewRef.current;
      if (view) replaceAllMatches(view, replacement);
    },
    focus() {
      viewRef.current?.focus();
    },
  };
}
