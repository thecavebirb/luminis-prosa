import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";

export interface AutocompleteSuggestion {
  label: string;
  insertText: string;
  kind: string;
}

export interface AutocompletePopupState {
  open: boolean;
  items: AutocompleteSuggestion[];
  selectedIndex: number;
  replaceFrom: number;
  replaceTo: number;
  coords: { left: number; top: number; bottom: number };
}

export interface ComputedSuggestions {
  items: AutocompleteSuggestion[];
  replaceFrom: number;
  replaceTo: number;
}

export type SuggestionProvider = (
  doc: PMNode,
  blockType: string,
  textBeforeCaret: string,
  blockStartContentPos: number
) => ComputedSuggestions | null;

export const CLOSED_AUTOCOMPLETE_STATE: AutocompletePopupState = {
  open: false,
  items: [],
  selectedIndex: 0,
  replaceFrom: 0,
  replaceTo: 0,
  coords: { left: 0, top: 0, bottom: 0 },
};

export function createSharedAutocompletePlugin(
  pluginKey: PluginKey<AutocompletePopupState>,
  computeSuggestions: SuggestionProvider,
  onChange: (state: AutocompletePopupState) => void
): Plugin<AutocompletePopupState> {
  return new Plugin<AutocompletePopupState>({
    key: pluginKey,
    state: {
      init: () => CLOSED_AUTOCOMPLETE_STATE,
      apply(tr, prev) {
        const meta = tr.getMeta(pluginKey) as
          | Partial<AutocompletePopupState>
          | undefined;
        return meta ? { ...prev, ...meta } : prev;
      },
    },
    props: {
      handleKeyDown(view, event) {
        const st = pluginKey.getState(view.state);
        if (!st || !st.open || st.items.length === 0) return false;

        if (event.key === "ArrowDown") {
          event.preventDefault();
          const next = (st.selectedIndex + 1) % st.items.length;
          view.dispatch(view.state.tr.setMeta(pluginKey, { selectedIndex: next }));
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          const next = (st.selectedIndex - 1 + st.items.length) % st.items.length;
          view.dispatch(view.state.tr.setMeta(pluginKey, { selectedIndex: next }));
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          applySharedAutocompleteItem(pluginKey, view, st.items[st.selectedIndex]);
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          view.dispatch(view.state.tr.setMeta(pluginKey, CLOSED_AUTOCOMPLETE_STATE));
          return true;
        }
        return false;
      },
    },
    view() {
      return {
        update(view, prevState) {
          const st = pluginKey.getState(view.state) ?? CLOSED_AUTOCOMPLETE_STATE;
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
              view.dispatch(view.state.tr.setMeta(pluginKey, CLOSED_AUTOCOMPLETE_STATE));
            }
            onChange(CLOSED_AUTOCOMPLETE_STATE);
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
          const computed = computeSuggestions(
            view.state.doc,
            bType,
            textBefore,
            blockContentStart
          );

          if (!computed) {
            if (st.open) {
              view.dispatch(view.state.tr.setMeta(pluginKey, CLOSED_AUTOCOMPLETE_STATE));
            }
            onChange(CLOSED_AUTOCOMPLETE_STATE);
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
            view.dispatch(view.state.tr.setMeta(pluginKey, nextState));
          }
        },
      };
    },
  });
}

export function applySharedAutocompleteItem(
  pluginKey: PluginKey<AutocompletePopupState>,
  view: EditorView,
  item: AutocompleteSuggestion
) {
  const st = pluginKey.getState(view.state);
  if (!st || !st.open) return;
  let tr = view.state.tr.insertText(item.insertText, st.replaceFrom, st.replaceTo);
  const newCaret = st.replaceFrom + item.insertText.length;
  tr = tr
    .setSelection(TextSelection.create(tr.doc, newCaret))
    .setMeta(pluginKey, { open: false, items: [] });
  view.dispatch(tr);
  view.focus();
}
