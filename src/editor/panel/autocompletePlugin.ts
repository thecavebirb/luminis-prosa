import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  AutocompletePopupState,
  AutocompleteSuggestion,
} from "../screenplay/autocompletePlugin";

export const panelAutocompleteKey = new PluginKey<AutocompletePopupState>(
  "luminis-panel-autocomplete"
);

// Kenny Porter / Dark Horse lowercase delivery cues: e.g. "MAN: (weak)"
const PORTER_CUES = [
  "(weak)",
  "(off)",
  "(whisper)",
  "(burst)",
  "(thought)",
  "(radio)",
  "(v.o.)",
  "(cont'd)",
];

const SCROLL_CUES = [
  "SCROLL PAUSE",
  "BELOW-THE-FOLD REVEAL",
  "TIME TRANSITION",
];

function collectCharacters(doc: PMNode): string[] {
  const counts = new Map<string, number>();
  doc.descendants((node) => {
    if (node.type.name === "character") {
      const raw = node.textContent.trim().toUpperCase();
      const base = raw
        .replace(/:.*$/, "")
        .replace(/\s*\([^)]*\)\s*$/, "")
        .trim();
      if (base.length >= 2) {
        counts.set(base, (counts.get(base) ?? 0) + 1);
      }
    }
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
}

function computePanelSuggestions(
  doc: PMNode,
  blockType: string,
  textBeforeCaret: string,
  blockStartContentPos: number
): {
  items: AutocompleteSuggestion[];
  replaceFrom: number;
  replaceTo: number;
} | null {
  const caretPos = blockStartContentPos + textBeforeCaret.length;

  if (blockType === "character") {
    const parenIdx = textBeforeCaret.lastIndexOf("(");
    if (parenIdx >= 0) {
      const partial = textBeforeCaret.slice(parenIdx).toLowerCase();
      const items = PORTER_CUES.filter(
        (e) => e.startsWith(partial) && e !== partial
      ).map((e) => ({
        label: e,
        insertText: e,
        kind: "Cue",
      }));
      if (items.length === 0) return null;
      return {
        items,
        replaceFrom: blockStartContentPos + parenIdx,
        replaceTo: caretPos,
      };
    }

    if (textBeforeCaret.includes(":")) return null;
    const trimmed = textBeforeCaret.trimStart().toUpperCase();
    if (!trimmed) return null;
    const chars = collectCharacters(doc);
    const items = chars
      .filter((c) => c.startsWith(trimmed) && c !== trimmed)
      .slice(0, 8)
      .map((c) => ({
        label: `${c}:`,
        insertText: `${c}:`,
        kind: "Character",
      }));
    if (items.length === 0) return null;
    return { items, replaceFrom: blockStartContentPos, replaceTo: caretPos };
  }

  if (blockType === "scroll_cue") {
    const upper = textBeforeCaret.trimStart().toUpperCase();
    const items = SCROLL_CUES.filter(
      (c) => (!upper || c.startsWith(upper)) && c !== upper
    ).map((c) => ({
      label: c,
      insertText: c,
      kind: "Scroll",
    }));
    if (items.length === 0) return null;
    return { items, replaceFrom: blockStartContentPos, replaceTo: caretPos };
  }

  return null;
}

export function createPanelAutocompletePlugin(
  onChange: (state: AutocompletePopupState) => void
): Plugin<AutocompletePopupState> {
  const closed: AutocompletePopupState = {
    open: false,
    items: [],
    selectedIndex: 0,
    replaceFrom: 0,
    replaceTo: 0,
    coords: { left: 0, top: 0, bottom: 0 },
  };

  return new Plugin<AutocompletePopupState>({
    key: panelAutocompleteKey,
    state: {
      init: () => closed,
      apply(tr, prev) {
        const meta = tr.getMeta(panelAutocompleteKey) as
          | Partial<AutocompletePopupState>
          | undefined;
        if (meta) return { ...prev, ...meta };
        return prev;
      },
    },
    props: {
      handleKeyDown(view, event) {
        const st = panelAutocompleteKey.getState(view.state);
        if (!st || !st.open || st.items.length === 0) return false;

        if (event.key === "ArrowDown") {
          event.preventDefault();
          const next = (st.selectedIndex + 1) % st.items.length;
          view.dispatch(
            view.state.tr.setMeta(panelAutocompleteKey, { selectedIndex: next })
          );
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          const next = (st.selectedIndex - 1 + st.items.length) % st.items.length;
          view.dispatch(
            view.state.tr.setMeta(panelAutocompleteKey, { selectedIndex: next })
          );
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          applyPanelAutocompleteItem(view, st.items[st.selectedIndex]);
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          view.dispatch(view.state.tr.setMeta(panelAutocompleteKey, closed));
          return true;
        }
        return false;
      },
    },
    view() {
      return {
        update(view, prevState) {
          const st = panelAutocompleteKey.getState(view.state) ?? closed;
          if (
            view.state.doc.eq(prevState.doc) &&
            view.state.selection.eq(prevState.selection)
          ) {
            onChange(st);
            return;
          }

          const { $from, empty } = view.state.selection;
          if (!empty || !view.hasFocus()) {
            if (st.open) {
              view.dispatch(view.state.tr.setMeta(panelAutocompleteKey, closed));
            }
            onChange(closed);
            return;
          }

          const bType = $from.parent.type.name;
          const blockContentStart = $from.start($from.depth);
          const textBefore = $from.parent.textBetween(
            0,
            $from.parentOffset,
            undefined,
            " "
          );
          const computed = computePanelSuggestions(
            view.state.doc,
            bType,
            textBefore,
            blockContentStart
          );

          if (!computed) {
            if (st.open) {
              view.dispatch(view.state.tr.setMeta(panelAutocompleteKey, closed));
            }
            onChange(closed);
            return;
          }

          let coords = { left: 100, top: 100, bottom: 120 };
          try {
            coords = view.coordsAtPos($from.pos);
          } catch {
            // ignore
          }
          const nextState: AutocompletePopupState = {
            open: true,
            items: computed.items,
            selectedIndex: Math.min(st.selectedIndex, computed.items.length - 1),
            replaceFrom: computed.replaceFrom,
            replaceTo: computed.replaceTo,
            coords,
          };
          onChange(nextState);
          if (
            !st.open ||
            st.replaceFrom !== nextState.replaceFrom ||
            st.replaceTo !== nextState.replaceTo ||
            st.items.length !== nextState.items.length
          ) {
            view.dispatch(view.state.tr.setMeta(panelAutocompleteKey, nextState));
          }
        },
      };
    },
  });
}

export function applyPanelAutocompleteItem(
  view: EditorView,
  item: AutocompleteSuggestion
) {
  const st = panelAutocompleteKey.getState(view.state);
  if (!st || !st.open) return;
  let tr = view.state.tr.insertText(item.insertText, st.replaceFrom, st.replaceTo);
  const newCaret = st.replaceFrom + item.insertText.length;
  tr = tr
    .setSelection(TextSelection.create(tr.doc, newCaret))
    .setMeta(panelAutocompleteKey, { open: false, items: [] });
  view.dispatch(tr);
  view.focus();
}
