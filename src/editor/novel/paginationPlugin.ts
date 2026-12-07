import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { NovelLayout, NovelMetadata } from "../../types/luminis";

export const novelPaginationKey = new PluginKey<{
  decos: DecorationSet;
  totalPages: number;
}>("luminis-novel-pagination");

function makeNovelBreakDom(
  pageNum: number,
  layout: NovelLayout,
  metadata: NovelMetadata
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "novel-page-break";
  wrap.contentEditable = "false";

  const footer = document.createElement("div");
  footer.className = "novel-page-break-footer";
  wrap.appendChild(footer);

  const gap = document.createElement("div");
  gap.className = "novel-page-break-gap";
  wrap.appendChild(gap);

  const header = document.createElement("div");
  header.className = "novel-page-break-header";
  if (layout === "shunn") {
    const surname = (
      metadata.surname ||
      metadata.author.split(/\s+/).pop() ||
      "AUTHOR"
    ).toUpperCase();
    const title = (metadata.title || "UNTITLED").toUpperCase();
    header.textContent = `${surname} / ${title} / ${pageNum}`;
  } else {
    header.textContent = `${pageNum}`;
  }
  wrap.appendChild(header);

  return wrap;
}

function buildNovelPagination(
  doc: PMNode,
  layout: NovelLayout,
  metadata: NovelMetadata
): { decos: DecorationSet; totalPages: number } {
  if (layout === "flow") {
    return { decos: DecorationSet.empty, totalPages: 1 };
  }

  const maxLines = layout === "shunn" ? 25 : 32;
  const charsPerLine = layout === "shunn" ? 60 : 64;
  const decos: Decoration[] = [];

  let page = 1;
  let lineOnPage = 0;
  let pos = 0;
  let hasContent = false;

  for (let i = 0; i < doc.childCount; i++) {
    const node = doc.child(i);
    const t = node.type.name;

    if (t === "chapter_heading") {
      if (hasContent) {
        page += 1;
        lineOnPage = 0;
        hasContent = false;
        const p = page;
        decos.push(
          Decoration.widget(pos, () => makeNovelBreakDom(p, layout, metadata), {
            side: -1,
            key: `nv-pb-${p}-${pos}`,
          })
        );
      }
      lineOnPage += layout === "shunn" ? 6 : 7;
      hasContent = true;
    } else if (t === "scene_break") {
      lineOnPage += 2;
      hasContent = true;
    } else {
      const len = Math.max(1, node.textContent.length);
      const lines = Math.max(1, Math.ceil(len / charsPerLine));
      if (hasContent && lineOnPage + lines > maxLines) {
        page += 1;
        lineOnPage = 0;
        const p = page;
        decos.push(
          Decoration.widget(pos, () => makeNovelBreakDom(p, layout, metadata), {
            side: -1,
            key: `nv-pb-${p}-${pos}`,
          })
        );
      }
      lineOnPage += lines;
      hasContent = true;
    }

    pos += node.nodeSize;
  }

  return {
    decos: DecorationSet.create(doc, decos),
    totalPages: page,
  };
}

export function createNovelPaginationPlugin(
  getLayout: () => NovelLayout,
  getMetadata: () => NovelMetadata,
  onPages?: (total: number) => void
): Plugin {
  return new Plugin({
    key: novelPaginationKey,
    state: {
      init(_cfg, state) {
        const res = buildNovelPagination(state.doc, getLayout(), getMetadata());
        onPages?.(res.totalPages);
        return res;
      },
      apply(tr, prev) {
        if (!tr.docChanged && !tr.getMeta("luminis-novel-repaginate")) {
          return prev;
        }
        const res = buildNovelPagination(tr.doc, getLayout(), getMetadata());
        onPages?.(res.totalPages);
        return res;
      },
    },
    props: {
      decorations(state) {
        return novelPaginationKey.getState(state)?.decos ?? DecorationSet.empty;
      },
    },
  });
}
