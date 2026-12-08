import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { RevisionState } from "../../types/luminis";

export const revisionPluginKey = new PluginKey("luminis-revision");

export function createRevisionPlugin(getRevision: () => RevisionState): Plugin {
  return new Plugin({
    key: revisionPluginKey,
    props: {
      decorations(state) {
        const rev = getRevision();
        const revised = rev.revised_blocks;
        const omitted = new Set(rev.omitted_scene_ids);
        const hasAny = Object.keys(revised).length > 0 || omitted.size > 0;
        if (!hasAny) return null;

        const setColorMap = new Map<string, string>();
        for (const s of rev.sets) {
          setColorMap.set(s.id, s.color);
        }

        const decos: Decoration[] = [];
        state.doc.forEach((node, offset) => {
          const id = String(node.attrs.id || "");
          if (!id) return;
          const revSetId = revised[id];
          const isOmitted = omitted.has(id);
          if (revSetId || isOmitted) {
            const color = revSetId
              ? setColorMap.get(revSetId) || "var(--info)"
              : "var(--danger)";
            decos.push(
              Decoration.node(offset, offset + node.nodeSize, {
                class: `${revSetId ? "pm-block-revised" : ""} ${isOmitted ? "pm-scene-omitted" : ""}`.trim(),
                style: `--rev-color: ${color};`,
              })
            );
          }
        });

        return decos.length > 0 ? DecorationSet.create(state.doc, decos) : null;
      },
    },
  });
}
