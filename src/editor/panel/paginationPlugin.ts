import { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { PaperSize } from "../../types/luminis";

export interface PanelPaginationMeta {
  totalPages: number;
  blockPages: Map<string, number>;
}

export const panelPaginationKey = new PluginKey<{
  decos: DecorationSet;
  meta: PanelPaginationMeta;
}>("luminis-panel-pagination");

function estimateLines(text: string, cols: number, extraPrefixChars = 0): number {
  const totalText = "x".repeat(extraPrefixChars) + text.trim();
  if (!totalText.trim()) return 1;
  const words = totalText.split(/\s+/);
  let col = 0;
  let lines = 1;
  for (const w of words) {
    if (col === 0) {
      col = w.length;
    } else if (col + 1 + w.length <= cols) {
      col += 1 + w.length;
    } else {
      lines += 1;
      col = w.length;
    }
  }
  return Math.max(1, lines);
}

function spaceBefore(type: string, isFirst: boolean): number {
  if (isFirst) return 0;
  switch (type) {
    case "script_title":
      return 0;
    case "page_heading":
      return 2;
    case "dialogue":
      return 0;
    default:
      return 1;
  }
}

function makePorterPageBreakDom(nextPageNum: number, runningHeader: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "luminis-page-break pn-page-break";
  wrap.contentEditable = "false";

  const footer = document.createElement("div");
  footer.className = "luminis-page-break-footer";
  wrap.appendChild(footer);

  const gap = document.createElement("div");
  gap.className = "luminis-page-break-gap";
  wrap.appendChild(gap);

  const header = document.createElement("div");
  header.className = "pn-page-break-header";
  const left = document.createElement("span");
  left.textContent = runningHeader;
  const right = document.createElement("span");
  right.textContent = String(nextPageNum);
  header.appendChild(left);
  header.appendChild(right);
  wrap.appendChild(header);

  return wrap;
}

function buildPanelPagination(
  doc: PMNode,
  paperSize: PaperSize,
  runningHeader: string
): { decos: DecorationSet; meta: PanelPaginationMeta } {
  const maxLines = paperSize === "a4" ? 46 : 42;
  const cols = paperSize === "a4" ? 64 : 66;
  const decorations: Decoration[] = [];
  const blockPages = new Map<string, number>();

  let currentPage = 1;
  let lineOnPage = 0;
  let pos = 0;
  let hasPrintedOnPage = false;

  for (let i = 0; i < doc.childCount; i++) {
    const node = doc.child(i);
    const nodeEnd = pos + node.nodeSize;
    const type = node.type.name;
    const blockId = String(node.attrs.id || "");

    let linesNeeded = 1;
    if (type === "script_title") {
      linesNeeded = 2;
    } else if (type === "page_heading") {
      linesNeeded = 2;
    } else if (type === "panel") {
      linesNeeded = estimateLines(node.textContent, cols, 9); // "Panel 1. "
    } else if (type === "caption" || type === "sfx") {
      // Two-line Porter/Dark Horse block: label line + content line(s)
      linesNeeded = 1 + estimateLines(node.textContent, cols);
    } else {
      linesNeeded = estimateLines(node.textContent, cols);
    }

    const sb = spaceBefore(type, !hasPrintedOnPage);
    const keepExtra =
      (type === "page_heading" || type === "character") && i + 1 < doc.childCount
        ? 2
        : 0;

    if (hasPrintedOnPage && lineOnPage + sb + linesNeeded + keepExtra > maxLines) {
      currentPage += 1;
      lineOnPage = 0;
      hasPrintedOnPage = false;
      const pageNum = currentPage;
      const hdr = runningHeader;
      decorations.push(
        Decoration.widget(pos, () => makePorterPageBreakDom(pageNum, hdr), {
          side: -1,
          key: `pnpb-${pageNum}-${pos}`,
        })
      );
    }

    if (blockId) blockPages.set(blockId, currentPage);
    const actualSb = hasPrintedOnPage ? sb : 0;
    lineOnPage += actualSb + linesNeeded;
    hasPrintedOnPage = true;
    pos = nodeEnd;
  }

  return {
    decos: DecorationSet.create(doc, decorations),
    meta: { totalPages: Math.max(1, currentPage), blockPages },
  };
}

export function createPanelPaginationPlugin(
  getPaperSize: () => PaperSize,
  getRunningHeader: () => string,
  onMeta: (meta: PanelPaginationMeta) => void
) {
  return new Plugin<{ decos: DecorationSet; meta: PanelPaginationMeta }>({
    key: panelPaginationKey,
    state: {
      init(_, state) {
        const built = buildPanelPagination(
          state.doc,
          getPaperSize(),
          getRunningHeader()
        );
        onMeta(built.meta);
        return built;
      },
      apply(tr, prev) {
        if (!tr.docChanged && !tr.getMeta("luminis-repaginate")) {
          return prev;
        }
        const built = buildPanelPagination(
          tr.doc,
          getPaperSize(),
          getRunningHeader()
        );
        onMeta(built.meta);
        return built;
      },
    },
    props: {
      decorations(state) {
        return panelPaginationKey.getState(state)?.decos ?? DecorationSet.empty;
      },
    },
  });
}
