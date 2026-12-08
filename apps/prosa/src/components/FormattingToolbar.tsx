import {
  Bold,
  Columns2,
  Italic,
  Minus,
  Redo2,
  Scissors,
  Search,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { NOVEL_ELEMENT_LABELS, NovelElementType } from "../editor/novel/schema";
import { PANEL_ELEMENT_LABELS, PanelElementType } from "../editor/panel/schema";
import {
  SCREENPLAY_ELEMENT_LABELS,
  ScreenplayElementType,
} from "../editor/screenplay/schema";
import { EditorFormatState, InlineMarkName } from "../editor/shared/editorHandle";
import { DocumentKind, PanelScriptDoc } from "../types/luminis";

interface FormattingToolbarProps {
  kind: DocumentKind;
  panelDoc?: PanelScriptDoc | null;
  activeScreenplayElement: ScreenplayElementType;
  activeNovelElement: NovelElementType;
  activePanelElement: PanelElementType;
  formatState: EditorFormatState;
  findOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleMark: (mark: InlineMarkName) => void;
  onSelectScreenplayElement: (t: ScreenplayElementType) => void;
  onSelectNovelElement: (t: NovelElementType) => void;
  onSelectPanelElement: (t: PanelElementType) => void;
  onToggleDualDialogue: () => void;
  onInsertSceneBreak: () => void;
  onCutToBoneyard: () => void;
  onToggleFind: () => void;
}

const PANEL_QUICK_ELEMENTS: { type: PanelElementType; label: string; webtoonLabel?: string }[] = [
  { type: "page_heading", label: "Page", webtoonLabel: "Episode" },
  { type: "panel", label: "Panel" },
  { type: "character", label: "Character" },
  { type: "dialogue", label: "Dialogue" },
  { type: "caption", label: "Caption" },
  { type: "sfx", label: "SFX" },
];

export function FormattingToolbar({
  kind,
  panelDoc,
  activeScreenplayElement,
  activeNovelElement,
  activePanelElement,
  formatState,
  findOpen,
  onUndo,
  onRedo,
  onToggleMark,
  onSelectScreenplayElement,
  onSelectNovelElement,
  onSelectPanelElement,
  onToggleDualDialogue,
  onInsertSceneBreak,
  onCutToBoneyard,
  onToggleFind,
}: FormattingToolbarProps) {
  // Keep ProseMirror selection intact when clicking toolbar buttons
  const keepSelection = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const isWebtoon = kind === "panel" && panelDoc?.format === "webtoon";

  return (
    <div className="format-toolbar" role="toolbar" aria-label="Formatting">
      <div className="format-toolbar-group">
        <button
          type="button"
          className="format-btn"
          onMouseDown={keepSelection}
          onClick={onUndo}
          disabled={!formatState.canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="format-btn"
          onMouseDown={keepSelection}
          onClick={onRedo}
          disabled={!formatState.canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={14} aria-hidden="true" />
        </button>
      </div>

      <span className="format-toolbar-sep" aria-hidden="true" />

      <div className="format-toolbar-group">
        {kind === "screenplay" ? (
          <select
            className="format-element-select"
            value={activeScreenplayElement}
            onChange={(e) =>
              onSelectScreenplayElement(e.target.value as ScreenplayElementType)
            }
            title="Screenplay Element (Tab / Ctrl+1..8)"
            aria-label="Screenplay Element"
          >
            {(Object.keys(SCREENPLAY_ELEMENT_LABELS) as ScreenplayElementType[]).map(
              (key) => (
                <option key={key} value={key}>
                  {SCREENPLAY_ELEMENT_LABELS[key]}
                </option>
              )
            )}
          </select>
        ) : kind === "panel" && panelDoc ? (
          <select
            className="format-element-select"
            value={activePanelElement}
            onChange={(e) =>
              onSelectPanelElement(e.target.value as PanelElementType)
            }
            title="Panel Script Element (Tab / Shift+Tab / Ctrl+1..8)"
            aria-label="Panel Script Element"
          >
            {(Object.keys(PANEL_ELEMENT_LABELS) as PanelElementType[])
              .filter(
                (key) =>
                  panelDoc.format === "webtoon" ||
                  (key !== "scroll_cue" && key !== "hook") ||
                  key === activePanelElement
              )
              .map((key) => (
                <option key={key} value={key}>
                  {PANEL_ELEMENT_LABELS[key]}
                </option>
              ))}
          </select>
        ) : (
          <select
            className="format-element-select"
            value={activeNovelElement}
            onChange={(e) =>
              onSelectNovelElement(e.target.value as NovelElementType)
            }
            title="Block Style (Ctrl+1..4)"
            aria-label="Block Style"
          >
            {(Object.keys(NOVEL_ELEMENT_LABELS) as NovelElementType[]).map((key) => (
              <option key={key} value={key}>
                {NOVEL_ELEMENT_LABELS[key]}
              </option>
            ))}
          </select>
        )}
      </div>

      <span className="format-toolbar-sep" aria-hidden="true" />

      {kind === "panel" ? (
        <div className="format-toolbar-group">
          {PANEL_QUICK_ELEMENTS.map((item) => (
            <button
              key={item.type}
              type="button"
              className={`format-btn format-btn-text ${
                activePanelElement === item.type ? "active" : ""
              }`}
              onMouseDown={keepSelection}
              onClick={() => onSelectPanelElement(item.type)}
              aria-pressed={activePanelElement === item.type}
              title={`Switch to ${isWebtoon && item.webtoonLabel ? item.webtoonLabel : item.label}`}
            >
              {isWebtoon && item.webtoonLabel ? item.webtoonLabel : item.label}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="format-toolbar-group">
            <button
              type="button"
              className={`format-btn ${formatState.bold ? "active" : ""}`}
              onMouseDown={keepSelection}
              onClick={() => onToggleMark("bold")}
              aria-pressed={formatState.bold}
              title="Bold (Ctrl+B)"
              aria-label="Bold"
            >
              <Bold size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`format-btn ${formatState.italic ? "active" : ""}`}
              onMouseDown={keepSelection}
              onClick={() => onToggleMark("italic")}
              aria-pressed={formatState.italic}
              title="Italic (Ctrl+I)"
              aria-label="Italic"
            >
              <Italic size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`format-btn ${formatState.underline ? "active" : ""}`}
              onMouseDown={keepSelection}
              onClick={() => onToggleMark("underline")}
              aria-pressed={formatState.underline}
              title="Underline (Ctrl+U)"
              aria-label="Underline"
            >
              <Underline size={14} aria-hidden="true" />
            </button>
            {kind === "novel" && (
              <button
                type="button"
                className={`format-btn ${formatState.strike ? "active" : ""}`}
                onMouseDown={keepSelection}
                onClick={() => onToggleMark("strike")}
                aria-pressed={formatState.strike}
                title="Strikethrough"
                aria-label="Strikethrough"
              >
                <Strikethrough size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="format-toolbar-sep" aria-hidden="true" />

          <div className="format-toolbar-group">
            {kind === "screenplay" ? (
              <button
                type="button"
                className={`format-btn format-btn-text ${
                  formatState.inDualDialogue ? "active" : ""
                }`}
                onMouseDown={keepSelection}
                onClick={onToggleDualDialogue}
                aria-pressed={formatState.inDualDialogue}
                title="Toggle Dual Dialogue (Ctrl+Shift+D)"
              >
                <Columns2 size={13} aria-hidden="true" />
                <span>Dual Dialogue</span>
              </button>
            ) : (
              <button
                type="button"
                className="format-btn format-btn-text"
                onMouseDown={keepSelection}
                onClick={onInsertSceneBreak}
                title="Insert Scene Break (* * *) (Ctrl+Shift+B)"
              >
                <Minus size={13} aria-hidden="true" />
                <span>Scene Break</span>
              </button>
            )}

            <button
              type="button"
              className="format-btn"
              onMouseDown={keepSelection}
              onClick={onCutToBoneyard}
              title="Cut Selection to Boneyard (Ctrl+Shift+X)"
              aria-label="Cut Selection to Boneyard"
            >
              <Scissors size={14} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      <div className="format-toolbar-spacer" />

      <div className="format-toolbar-group">
        <button
          type="button"
          className={`format-btn ${findOpen ? "active" : ""}`}
          onMouseDown={keepSelection}
          onClick={onToggleFind}
          aria-pressed={findOpen}
          title="Find & Replace (Ctrl+F)"
          aria-label="Find and Replace"
        >
          <Search size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
