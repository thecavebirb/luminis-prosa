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

export const autocompleteKey = new PluginKey<AutocompletePopupState>(
  "luminis-autocomplete"
);

const SLUG_PREFIXES = ["INT. ", "EXT. ", "INT./EXT. ", "EST. "];
const TIMES_OF_DAY = [
  "DAY",
  "NIGHT",
  "CONTINUOUS",
  "LATER",
  "MOMENTS LATER",
  "DAWN",
  "DUSK",
];
const CHAR_EXTENSIONS = ["(V.O.)", "(O.S.)", "(CONT'D)", "(PRE-LAP)", "(O.C.)"];

function collectCorpus(doc: PMNode): { characters: string[]; locations: string[] } {
  const charCounts = new Map<string, number>();
  const locCounts = new Map<string, number>();

  doc.descendants((node) => {
    if (node.type.name === "character") {
      const raw = node.textContent.trim().toUpperCase();
      const base = raw.replace(/\s*\([^)]*\)\s*$/, "").trim();
      if (base.length >= 2) {
        charCounts.set(base, (charCounts.get(base) ?? 0) + 1);
      }
    } else if (node.type.name === "scene_heading") {
      const raw = node.textContent.trim().toUpperCase();
      const withoutPrefix = raw.replace(
        /^(INT\.\/EXT\.|INT\/EXT\.|I\/E\.|INT\.|EXT\.|EST\.)\s*/,
        ""
      );
      const dash = withoutPrefix.lastIndexOf(" - ");
      const loc = (dash >= 0 ? withoutPrefix.slice(0, dash) : withoutPrefix).trim();
      if (loc.length >= 2) {
        locCounts.set(loc, (locCounts.get(loc) ?? 0) + 1);
      }
    }
  });

  const characters = Array.from(charCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  const locations = Array.from(locCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([loc]) => loc);
  return { characters, locations };
}

function computeSuggestions(
  doc: PMNode,
  blockType: string,
  textBeforeCaret: string,
  blockStartContentPos: number
): {
  items: AutocompleteSuggestion[];
  replaceFrom: number;
  replaceTo: number;
} | null {
  const { characters, locations } = collectCorpus(doc);
  const caretPos = blockStartContentPos + textBeforeCaret.length;

  if (blockType === "scene_heading") {
    const upper = textBeforeCaret.toUpperCase();
    // 1. After " - ": suggest Time of Day
    const dashIdx = upper.lastIndexOf(" - ");
    if (dashIdx >= 0) {
      const partialTod = upper.slice(dashIdx + 3);
      const items = TIMES_OF_DAY.filter((t) => t.startsWith(partialTod)).map((t) => ({
        label: t,
        insertText: t,
        kind: "Time",
      }));
      if (items.length === 0) return null;
      return {
        items,
        replaceFrom: blockStartContentPos + dashIdx + 3,
        replaceTo: caretPos,
      };
    }

    // 2. Prefix completion if no prefix yet
    const prefixMatch = /^(INT\.\/EXT\.|INT\/EXT\.|I\/E\.|INT\.|EXT\.|EST\.)\s+(.*)$/i.exec(
      textBeforeCaret
    );
    if (!prefixMatch) {
      if (!upper.trim()) return null;
      const items = SLUG_PREFIXES.filter((p) => p.startsWith(upper.trim())).map((p) => ({
        label: p.trim(),
        insertText: p,
        kind: "Prefix",
      }));
      if (items.length === 0) return null;
      return { items, replaceFrom: blockStartContentPos, replaceTo: caretPos };
    }

    // 3. Location completion after prefix
    const partialLoc = prefixMatch[2].toUpperCase();
    const prefixLen = textBeforeCaret.length - prefixMatch[2].length;
    const items = locations
      .filter((loc) => loc.startsWith(partialLoc) && loc !== partialLoc)
      .slice(0, 8)
      .map((loc) => ({
        label: loc,
        insertText: `${loc} - `,
        kind: "Location",
      }));
    if (items.length === 0) return null;
    return {
      items,
      replaceFrom: blockStartContentPos + prefixLen,
      replaceTo: caretPos,
    };
  }

  if (blockType === "character") {
    const upper = textBeforeCaret.toUpperCase();
    const parenIdx = upper.indexOf("(");
    if (parenIdx >= 0) {
      const partialExt = upper.slice(parenIdx);
      const items = CHAR_EXTENSIONS.filter((e) => e.startsWith(partialExt)).map((e) => ({
        label: e,
        insertText: e,
        kind: "Ext",
      }));
      if (items.length === 0) return null;
      return {
        items,
        replaceFrom: blockStartContentPos + parenIdx,
        replaceTo: caretPos,
      };
    }
    const trimmed = upper.trimStart();
    if (!trimmed) return null;
    const items = characters
      .filter((c) => c.startsWith(trimmed) && c !== trimmed)
      .slice(0, 8)
      .map((c) => ({
        label: c,
        insertText: c,
        kind: "Character",
      }));
    if (items.length === 0) return null;
    return { items, replaceFrom: blockStartContentPos, replaceTo: caretPos };
  }

  return null;
}

export function createAutocompletePlugin(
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
    key: autocompleteKey,
    state: {
      init: () => closed,
      apply(tr, prev) {
        const meta = tr.getMeta(autocompleteKey) as
          | Partial<AutocompletePopupState>
          | undefined;
        if (meta) {
          return { ...prev, ...meta };
        }
        return prev;
      },
    },
    props: {
      handleKeyDown(view, event) {
        const st = autocompleteKey.getState(view.state);
        if (!st || !st.open || st.items.length === 0) return false;

        if (event.key === "ArrowDown") {
          event.preventDefault();
          const next = (st.selectedIndex + 1) % st.items.length;
          view.dispatch(view.state.tr.setMeta(autocompleteKey, { selectedIndex: next }));
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          const next = (st.selectedIndex - 1 + st.items.length) % st.items.length;
          view.dispatch(view.state.tr.setMeta(autocompleteKey, { selectedIndex: next }));
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          applyAutocompleteItem(view, st.items[st.selectedIndex]);
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          view.dispatch(view.state.tr.setMeta(autocompleteKey, closed));
          return true;
        }
        return false;
      },
    },
    view() {
      return {
        update(view, prevState) {
          const st = autocompleteKey.getState(view.state) ?? closed;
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
              view.dispatch(view.state.tr.setMeta(autocompleteKey, closed));
            }
            onChange(closed);
            return;
          }

          const bType = $from.parent.type.name;
          const blockContentStart = $from.start($from.depth);
          const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, " ");
          const computed = computeSuggestions(
            view.state.doc,
            bType,
            textBefore,
            blockContentStart
          );

          if (!computed) {
            if (st.open) {
              view.dispatch(view.state.tr.setMeta(autocompleteKey, closed));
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
          // Sync plugin state without infinite loop by avoiding dispatch if already matching
          if (
            !st.open ||
            st.replaceFrom !== nextState.replaceFrom ||
            st.replaceTo !== nextState.replaceTo ||
            st.items.length !== nextState.items.length
          ) {
            view.dispatch(view.state.tr.setMeta(autocompleteKey, nextState));
          }
        },
      };
    },
  });
}

export function applyAutocompleteItem(
  view: EditorView,
  item: AutocompleteSuggestion
) {
  const st = autocompleteKey.getState(view.state);
  if (!st || !st.open) return;
  let tr = view.state.tr.insertText(item.insertText, st.replaceFrom, st.replaceTo);
  const newCaret = st.replaceFrom + item.insertText.length;
  tr = tr
    .setSelection(TextSelection.create(tr.doc, newCaret))
    .setMeta(autocompleteKey, { open: false, items: [] });
  view.dispatch(tr);
  view.focus();
}
