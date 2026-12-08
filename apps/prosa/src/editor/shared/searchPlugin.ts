import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";

export interface SearchMatch {
  from: number;
  to: number;
}

export interface SearchState {
  query: string;
  caseSensitive: boolean;
  matches: SearchMatch[];
  activeIndex: number;
}

export const searchPluginKey = new PluginKey<SearchState>("luminis-search");

function findAllMatches(
  viewDoc: EditorView["state"]["doc"],
  query: string,
  caseSensitive: boolean
): SearchMatch[] {
  if (!query) return [];
  const matches: SearchMatch[] = [];
  const needle = caseSensitive ? query : query.toLowerCase();

  viewDoc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const hay = caseSensitive ? node.text : node.text.toLowerCase();
    let idx = 0;
    while (idx <= hay.length - needle.length) {
      const found = hay.indexOf(needle, idx);
      if (found < 0) break;
      matches.push({ from: pos + found, to: pos + found + needle.length });
      idx = found + Math.max(1, needle.length);
    }
  });
  return matches;
}

export function createSearchPlugin(): Plugin<SearchState> {
  return new Plugin<SearchState>({
    key: searchPluginKey,
    state: {
      init() {
        return { query: "", caseSensitive: false, matches: [], activeIndex: -1 };
      },
      apply(tr, prev) {
        const meta = tr.getMeta(searchPluginKey) as
          | Partial<SearchState>
          | undefined;
        let query = meta?.query !== undefined ? meta.query : prev.query;
        let caseSensitive =
          meta?.caseSensitive !== undefined ? meta.caseSensitive : prev.caseSensitive;
        let activeIndex =
          meta?.activeIndex !== undefined ? meta.activeIndex : prev.activeIndex;

        if (!tr.docChanged && !meta) {
          return prev;
        }
        const matches = findAllMatches(tr.doc, query, caseSensitive);
        if (matches.length === 0) {
          activeIndex = -1;
        } else if (activeIndex < 0 || activeIndex >= matches.length) {
          activeIndex = 0;
        }
        return { query, caseSensitive, matches, activeIndex };
      },
    },
    props: {
      decorations(state) {
        const s = searchPluginKey.getState(state);
        if (!s || s.matches.length === 0) return DecorationSet.empty;
        const decos = s.matches.map((m, idx) =>
          Decoration.inline(m.from, m.to, {
            class:
              idx === s.activeIndex
                ? "luminis-search-hit-active"
                : "luminis-search-hit",
          })
        );
        return DecorationSet.create(state.doc, decos);
      },
    },
  });
}

export function setSearchQuery(
  view: EditorView,
  query: string,
  caseSensitive: boolean
) {
  const tr = view.state.tr.setMeta(searchPluginKey, {
    query,
    caseSensitive,
    activeIndex: 0,
  });
  view.dispatch(tr);
  scrollToActiveMatch(view);
}

export function stepSearchMatch(view: EditorView, delta: number) {
  const s = searchPluginKey.getState(view.state);
  if (!s || s.matches.length === 0) return;
  const next = (s.activeIndex + delta + s.matches.length) % s.matches.length;
  view.dispatch(view.state.tr.setMeta(searchPluginKey, { activeIndex: next }));
  scrollToActiveMatch(view);
}

export function replaceCurrentMatch(view: EditorView, replacement: string) {
  const s = searchPluginKey.getState(view.state);
  if (!s || s.matches.length === 0 || s.activeIndex < 0) return;
  const m = s.matches[s.activeIndex];
  const tr = view.state.tr.insertText(replacement, m.from, m.to);
  view.dispatch(tr);
  scrollToActiveMatch(view);
}

export function replaceAllMatches(view: EditorView, replacement: string) {
  const s = searchPluginKey.getState(view.state);
  if (!s || s.matches.length === 0) return;
  let tr = view.state.tr;
  for (let i = s.matches.length - 1; i >= 0; i--) {
    const m = s.matches[i];
    tr = tr.insertText(replacement, m.from, m.to);
  }
  view.dispatch(tr);
}

function scrollToActiveMatch(view: EditorView) {
  const s = searchPluginKey.getState(view.state);
  if (!s || s.activeIndex < 0 || !s.matches[s.activeIndex]) return;
  const m = s.matches[s.activeIndex];
  const tr = view.state.tr
    .setSelection(TextSelection.create(view.state.doc, m.from, m.to))
    .scrollIntoView();
  view.dispatch(tr);
}
