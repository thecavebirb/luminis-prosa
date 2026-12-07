import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { PanelFormat } from "../../types/luminis";

export const panelNumberingKey = new PluginKey<DecorationSet>(
  "luminis-panel-numbering"
);

function buildNumberingDecorations(doc: PMNode, format: PanelFormat): DecorationSet {
  const decos: Decoration[] = [];
  let pageCount = 0;
  let panelCount = 0;
  let pos = 0;

  for (let i = 0; i < doc.childCount; i++) {
    const node = doc.child(i);
    const nodeEnd = pos + node.nodeSize;
    const type = node.type.name;

    if (type === "page_heading") {
      pageCount += 1;
      if (format === "comic") {
        panelCount = 0;
      }
      const prefix =
        format === "webtoon" ? `EPISODE ${pageCount}` : `PAGE ${pageCount}`;
      const suffix = node.textContent.trim();
      const label =
        suffix.length > 0 && !suffix.startsWith(":") ? `${prefix} ` : prefix;
      decos.push(
        Decoration.node(pos, nodeEnd, {
          "data-page-label": label,
        })
      );
    } else if (type === "panel") {
      panelCount += 1;
      const numStr =
        format === "webtoon"
          ? String(panelCount).padStart(2, "0")
          : String(panelCount);
      decos.push(
        Decoration.node(pos, nodeEnd, {
          "data-panel-label": `Panel ${numStr}. `,
        })
      );
    }

    pos = nodeEnd;
  }

  return DecorationSet.create(doc, decos);
}

/**
 * Auto-numbers `PAGE 1`, `PAGE 2`... (or `EPISODE 1`...) and inline `Panel 1. `, `Panel 2. `...
 * in Kenny Porter / Dark Horse comic script style without polluting editable text.
 */
export function createPanelNumberingPlugin(getFormat: () => PanelFormat): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: panelNumberingKey,
    state: {
      init(_, state) {
        return buildNumberingDecorations(state.doc, getFormat());
      },
      apply(tr, prev) {
        if (!tr.docChanged && !tr.getMeta("luminis-repaginate")) {
          return prev;
        }
        return buildNumberingDecorations(tr.doc, getFormat());
      },
    },
    props: {
      decorations(state) {
        return panelNumberingKey.getState(state) ?? DecorationSet.empty;
      },
    },
  });
}
