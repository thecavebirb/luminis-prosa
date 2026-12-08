import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  applySharedAutocompleteItem,
  AutocompletePopupState,
  AutocompleteSuggestion,
  ComputedSuggestions,
  createSharedAutocompletePlugin,
} from "../shared/autocompletePlugin";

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
): ComputedSuggestions | null {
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
    const items = collectCharacters(doc)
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
  return createSharedAutocompletePlugin(
    panelAutocompleteKey,
    computePanelSuggestions,
    onChange
  );
}

export function applyPanelAutocompleteItem(
  view: EditorView,
  item: AutocompleteSuggestion
) {
  applySharedAutocompleteItem(panelAutocompleteKey, view, item);
}
