import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { baseKeymap } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { AutocompletePopup } from "../../components/AutocompletePopup";
import { PanelScriptDoc, PaperSize } from "../../types/luminis";
import { AutocompletePopupState } from "../screenplay/autocompletePlugin";
import { createEnterGuardPlugin } from "../shared/enterGuardPlugin";
import { createFocusPlugin } from "../shared/focusPlugin";
import {
  createSearchPlugin,
  replaceAllMatches,
  replaceCurrentMatch,
  searchPluginKey,
  setSearchQuery,
  stepSearchMatch,
} from "../shared/searchPlugin";
import { createSmartTypographyPlugin } from "../shared/smartTypography";
import { createTypewriterPlugin } from "../shared/typewriterPlugin";
import {
  applyPanelAutocompleteItem,
  createPanelAutocompletePlugin,
} from "./autocompletePlugin";
import { panelDocToPM, PanelDocMeta, pmToPanelDoc } from "./convert";
import {
  createPanelInputRules,
  createPanelKeymap,
  setCurrentPanelBlockType,
} from "./keymap";
import { createPanelNumberingPlugin } from "./numberingPlugin";
import { createPanelPaginationPlugin, PanelPaginationMeta } from "./paginationPlugin";
import { PanelElementType, panelSchema } from "./schema";

export interface PanelScriptEditorHandle {
  setElementType: (t: PanelElementType) => void;
  cutSelectionToText: () => string;
  insertPlainText: (text: string) => void;
  jumpToBlockId: (blockId: string) => void;
  setSearch: (query: string, caseSensitive: boolean) => void;
  stepSearch: (delta: number) => void;
  replaceOne: (replacement: string) => void;
  replaceAll: (replacement: string) => void;
  focus: () => void;
}

interface PanelScriptEditorProps {
  tabId: string;
  doc: PanelScriptDoc;
  version: number;
  paperSize: PaperSize;
  focusMode: boolean;
  typewriterMode: boolean;
  onDocChange: (next: PanelScriptDoc) => void;
  onActiveElementChange: (el: PanelElementType) => void;
  onPaginationChange: (totalPages: number, activePage: number) => void;
  onSearchCountsChange?: (count: number, activeIndex: number) => void;
}

function buildRunningHeader(doc: PanelScriptDoc): string {
  const title = (doc.title || "TITLE").trim().toUpperCase();
  const issue = doc.issue_or_episode.trim()
    ? doc.format === "webtoon"
      ? `EP. ${doc.issue_or_episode.trim()}`
      : `#${doc.issue_or_episode.trim()}`
    : doc.format === "webtoon"
    ? "WEBTOON"
    : "ISSUE #1";
  const author = (doc.author || "WRITER").trim().toUpperCase();
  return `${title} / ${issue} / ${author}`;
}

export const PanelScriptEditor = forwardRef<PanelScriptEditorHandle, PanelScriptEditorProps>(
  function PanelScriptEditor(
    {
      tabId,
      doc,
      version,
      paperSize,
      focusMode,
      typewriterMode,
      onDocChange,
      onActiveElementChange,
      onPaginationChange,
      onSearchCountsChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);

    const runningHeader = buildRunningHeader(doc);
    const runningHeaderRef = useRef(runningHeader);
    runningHeaderRef.current = runningHeader;

    const metaRef = useRef<PanelDocMeta>({
      format: doc.format,
      title: doc.title,
      author: doc.author,
      issue_or_episode: doc.issue_or_episode,
    });
    metaRef.current = {
      format: doc.format,
      title: doc.title,
      author: doc.author,
      issue_or_episode: doc.issue_or_episode,
    };

    const paperRef = useRef(paperSize);
    paperRef.current = paperSize;
    const typewriterRef = useRef(typewriterMode);
    typewriterRef.current = typewriterMode;
    const paginationMetaRef = useRef<PanelPaginationMeta>({
      totalPages: 1,
      blockPages: new Map(),
    });

    const onDocChangeRef = useRef(onDocChange);
    onDocChangeRef.current = onDocChange;
    const onActiveElRef = useRef(onActiveElementChange);
    onActiveElRef.current = onActiveElementChange;
    const onPagChangeRef = useRef(onPaginationChange);
    onPagChangeRef.current = onPaginationChange;
    const onSearchCountRef = useRef(onSearchCountsChange);
    onSearchCountRef.current = onSearchCountsChange;

    const [acState, setAcState] = useState<AutocompletePopupState>({
      open: false,
      items: [],
      selectedIndex: 0,
      replaceFrom: 0,
      replaceTo: 0,
      coords: { left: 0, top: 0, bottom: 0 },
    });

    useEffect(() => {
      if (!mountRef.current) return;

      const pmDoc = panelDocToPM(doc);
      const state = EditorState.create({
        schema: panelSchema,
        doc: pmDoc,
        plugins: [
          history(),
          createEnterGuardPlugin(),
          createPanelInputRules(),
          createSmartTypographyPlugin(false),
          createPanelAutocompletePlugin((nextAc) => setAcState(nextAc)),
          createPanelKeymap(() => metaRef.current.format),
          keymap({
            "Mod-z": undo,
            "Mod-y": redo,
            "Mod-Shift-z": redo,
            ...baseKeymap,
          }),
          createPanelNumberingPlugin(() => metaRef.current.format),
          createFocusPlugin(),
          createSearchPlugin(),
          createTypewriterPlugin(() => typewriterRef.current),
          createPanelPaginationPlugin(
            () => paperRef.current,
            () => runningHeaderRef.current,
            (meta) => {
              paginationMetaRef.current = meta;
            }
          ),
        ],
      });

      const view = new EditorView(mountRef.current, {
        state,
        dispatchTransaction(tr) {
          const nextState = view.state.apply(tr);
          view.updateState(nextState);

          if (tr.docChanged) {
            onDocChangeRef.current(pmToPanelDoc(nextState.doc, metaRef.current));
          }

          const { $from } = nextState.selection;
          const parentName = $from.parent.type.name as PanelElementType;
          onActiveElRef.current(parentName);

          const topBlockId =
            $from.depth >= 1 ? String($from.node(1).attrs.id || "") : "";
          const activePage =
            paginationMetaRef.current.blockPages.get(topBlockId) ?? 1;
          onPagChangeRef.current(paginationMetaRef.current.totalPages, activePage);

          const ss = searchPluginKey.getState(nextState);
          if (ss) {
            onSearchCountRef.current?.(ss.matches.length, ss.activeIndex);
          }
        },
      });

      viewRef.current = view;
      onPagChangeRef.current(paginationMetaRef.current.totalPages, 1);
      const initialEl = view.state.selection.$from.parent.type.name as PanelElementType;
      onActiveElRef.current(initialEl);

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tabId, version]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch(view.state.tr.setMeta("luminis-repaginate", true));
    }, [paperSize, doc.format, runningHeader]);

    useImperativeHandle(ref, () => ({
      setElementType(t) {
        const view = viewRef.current;
        if (!view) return;
        setCurrentPanelBlockType(t)(view.state, view.dispatch);
        view.focus();
      },
      cutSelectionToText() {
        const view = viewRef.current;
        if (!view) return "";
        const { from, to, empty } = view.state.selection;
        if (empty) return "";
        const text = view.state.doc.textBetween(from, to, "\n\n").trim();
        if (!text) return "";
        view.dispatch(view.state.tr.deleteSelection().scrollIntoView());
        view.focus();
        return text;
      },
      insertPlainText(text) {
        const view = viewRef.current;
        if (!view || !text) return;
        view.dispatch(view.state.tr.insertText(text).scrollIntoView());
        view.focus();
      },
      jumpToBlockId(blockId) {
        const view = viewRef.current;
        if (!view) return;
        let targetPos: number | null = null;
        view.state.doc.descendants((node, pos) => {
          if (targetPos !== null) return false;
          if (String(node.attrs.id || "") === blockId) {
            targetPos = pos + 1;
            return false;
          }
        });
        if (targetPos !== null) {
          const safePos = Math.min(targetPos, view.state.doc.content.size);
          const tr = view.state.tr
            .setSelection(TextSelection.near(view.state.doc.resolve(safePos)))
            .scrollIntoView();
          view.dispatch(tr);
          view.focus();
        }
      },
      setSearch(query, caseSensitive) {
        const view = viewRef.current;
        if (!view) return;
        setSearchQuery(view, query, caseSensitive);
      },
      stepSearch(delta) {
        const view = viewRef.current;
        if (!view) return;
        stepSearchMatch(view, delta);
      },
      replaceOne(replacement) {
        const view = viewRef.current;
        if (!view) return;
        replaceCurrentMatch(view, replacement);
      },
      replaceAll(replacement) {
        const view = viewRef.current;
        if (!view) return;
        replaceAllMatches(view, replacement);
      },
      focus() {
        viewRef.current?.focus();
      },
    }));

    return (
      <>
        <div
          className={`screenplay-sheet panel-sheet ${
            paperSize === "a4" ? "paper-a4" : ""
          } ${focusMode ? "focus-mode-active" : ""}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              viewRef.current?.focus();
            }
          }}
        >
          <div className="pn-running-header" aria-hidden="true">
            <span>{runningHeader}</span>
            <span>1</span>
          </div>
          <div ref={mountRef} />
        </div>
        <AutocompletePopup
          state={acState}
          onPick={(item) => {
            if (viewRef.current) applyPanelAutocompleteItem(viewRef.current, item);
          }}
        />
      </>
    );
  }
);
