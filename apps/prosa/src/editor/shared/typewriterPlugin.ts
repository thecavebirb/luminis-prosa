import { Plugin, PluginKey } from "prosemirror-state";

export const typewriterKey = new PluginKey("luminis-typewriter");

export function createTypewriterPlugin(isEnabled: () => boolean): Plugin {
  return new Plugin({
    key: typewriterKey,
    view() {
      return {
        update(view, prevState) {
          if (!isEnabled()) return;
          if (
            view.state.selection.eq(prevState.selection) &&
            view.state.doc.eq(prevState.doc)
          ) {
            return;
          }
          const container = view.dom.closest(".editor-scroll");
          if (!container) return;
          try {
            const coords = view.coordsAtPos(view.state.selection.head);
            const rect = container.getBoundingClientRect();
            const targetY = rect.top + rect.height * 0.45;
            const delta = coords.top - targetY;
            if (Math.abs(delta) > 10) {
              container.scrollBy({ top: delta, behavior: "auto" });
            }
          } catch {
            // coordsAtPos can fail transiently on empty docs
          }
        },
      };
    },
  });
}
