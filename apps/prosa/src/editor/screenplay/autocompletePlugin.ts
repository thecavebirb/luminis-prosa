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

export type { AutocompletePopupState, AutocompleteSuggestion };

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
): ComputedSuggestions | null {
  const { characters, locations } = collectCorpus(doc);
  const caretPos = blockStartContentPos + textBeforeCaret.length;

  if (blockType === "scene_heading") {
    const upper = textBeforeCaret.toUpperCase();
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
  return createSharedAutocompletePlugin(autocompleteKey, computeSuggestions, onChange);
}

export function applyAutocompleteItem(
  view: EditorView,
  item: AutocompleteSuggestion
) {
  applySharedAutocompleteItem(autocompleteKey, view, item);
}
