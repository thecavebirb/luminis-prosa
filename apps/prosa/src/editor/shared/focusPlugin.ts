import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

export const focusKey = new PluginKey("luminis-focus");

export function createFocusPlugin(): Plugin {
  return new Plugin({
    key: focusKey,
    props: {
      decorations(state) {
        const { $from } = state.selection;
        if ($from.depth < 1) return DecorationSet.empty;
        const pos = $from.before(1);
        const node = state.doc.nodeAt(pos);
        if (!node) return DecorationSet.empty;
        return DecorationSet.create(state.doc, [
          Decoration.node(pos, pos + node.nodeSize, {
            class: "luminis-active-block",
          }),
        ]);
      },
    },
  });
}
