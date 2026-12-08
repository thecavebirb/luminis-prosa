import { useState } from "react";
import { FileText, FolderTree, GripVertical } from "lucide-react";
import {
  BinderFileEntry,
  DocumentKind,
  NovelReports,
  PanelScriptDoc,
  ScreenplayReports,
} from "../types/luminis";

interface NavigatorSidebarProps {
  kind: DocumentKind;
  screenplayReports: ScreenplayReports | null;
  novelReports: NovelReports | null;
  panelDoc?: PanelScriptDoc | null;
  binderFolder?: string | null;
  binderFiles?: BinderFileEntry[];
  selectedBinderPaths?: string[];
  onOpenProjectFolder?: () => void;
  onToggleBinderFile?: (filePath: string) => void;
  onSelectAllBinderFiles?: () => void;
  onJumpToBlock: (blockId: string) => void;
  onReorderScreenplayScene: (fromId: string, toId: string) => void;
  onReorderNovelSection: (fromId: string, toId: string) => void;
}

export function NavigatorSidebar({
  kind,
  screenplayReports,
  novelReports,
  panelDoc,
  binderFolder,
  binderFiles = [],
  selectedBinderPaths = [],
  onOpenProjectFolder,
  onToggleBinderFile,
  onSelectAllBinderFiles,
  onJumpToBlock,
  onReorderScreenplayScene,
  onReorderNovelSection,
}: NavigatorSidebarProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  return (
    <aside className="sidebar-left">
      <div className="sidebar-header">
        <span>
          {kind === "screenplay"
            ? "SCENES & ACTS"
            : kind === "panel"
            ? panelDoc?.format === "webtoon"
              ? "EPISODES & PANELS"
              : "PAGES & PANELS"
            : "CHAPTERS & SCENES"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {onOpenProjectFolder && (
            <button
              className="icon-btn"
              style={{ height: 22, padding: "0 5px" }}
              onClick={onOpenProjectFolder}
              title="Open Project Folder (Multi-file Binder / Scrivenings)" aria-label="Open Project Folder (Multi-file Binder / Scrivenings)"
            >
              <FolderTree size={13} />
            </button>
          )}
          <span>
            {kind === "screenplay"
              ? `${screenplayReports?.scene_count ?? 0}`
              : kind === "panel"
              ? `${panelDoc?.containers.length ?? 0}`
              : `${novelReports?.chapter_count ?? 0}`}
          </span>
        </div>
      </div>

      {binderFolder && binderFiles.length > 0 && (
        <div className="binder-section">
          <div className="binder-header">
            <span>BINDER · SCRIVENINGS</span>
            <button
              className="sprint-mini-btn"
              onClick={onSelectAllBinderFiles}
              title="Show all binder files continuously"
            >
              All ({binderFiles.length})
            </button>
          </div>
          <div className="binder-list">
            {binderFiles.map((bf) => {
              const checked = selectedBinderPaths.includes(bf.path);
              return (
                <label key={bf.path} className={`binder-item ${checked ? "active" : ""}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleBinderFile?.(bf.path)}
                  />
                  <FileText size={11} style={{ opacity: 0.65, flexShrink: 0 }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {bf.name}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="sidebar-scroll">
        {kind === "screenplay" &&
          screenplayReports?.outline.map((item, idx) => {
            const isScene = item.kind === "scene";
            const jumpTargetId = isScene
              ? item.block_id
              : screenplayReports.outline
                  .slice(idx + 1)
                  .find((o) => o.kind === "scene")?.block_id ?? item.block_id;
            return (
              <div
                key={item.block_id}
                draggable={isScene}
                onDragStart={() => isScene && setDraggingId(item.block_id)}
                onDragOver={(e) => {
                  if (isScene && draggingId && draggingId !== item.block_id) {
                    e.preventDefault();
                    setDragOverId(item.block_id);
                  }
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (isScene && draggingId && draggingId !== item.block_id) {
                    onReorderScreenplayScene(draggingId, item.block_id);
                  }
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onClick={() => onJumpToBlock(jumpTargetId)}
                className={`outline-item ${!isScene ? "is-section" : ""} ${
                  draggingId === item.block_id ? "dragging" : ""
                } ${dragOverId === item.block_id ? "drag-over" : ""}`}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  {isScene && (
                    <GripVertical size={12} style={{ opacity: 0.4, flexShrink: 0 }} />
                  )}
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.scene_number ? `${item.scene_number}. ` : ""}
                    {item.title || (isScene ? "UNTITLED SCENE" : "Section")}
                  </span>
                </span>
                <span className="outline-meta">
                  {isScene ? `p.${item.page} · ${item.eighths}` : `p.${item.page}`}
                </span>
              </div>
            );
          })}

        {kind === "novel" &&
          novelReports?.outline.map((item) => {
            const isChapter = item.kind === "chapter";
            return (
              <div
                key={item.block_id}
                draggable
                onDragStart={() => setDraggingId(item.block_id)}
                onDragOver={(e) => {
                  if (draggingId && draggingId !== item.block_id) {
                    e.preventDefault();
                    setDragOverId(item.block_id);
                  }
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingId && draggingId !== item.block_id) {
                    onReorderNovelSection(draggingId, item.block_id);
                  }
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onClick={() => onJumpToBlock(item.block_id)}
                className={`outline-item ${!isChapter ? "is-scene-sub" : ""} ${
                  draggingId === item.block_id ? "dragging" : ""
                } ${dragOverId === item.block_id ? "drag-over" : ""}`}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <GripVertical size={12} style={{ opacity: 0.4, flexShrink: 0 }} />
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontWeight: isChapter ? 600 : 450,
                    }}
                  >
                    {item.title || (isChapter ? "Untitled Chapter" : "Untitled Scene")}
                  </span>
                </span>
                <span className="outline-meta">
                  {item.word_count.toLocaleString()} {item.word_count === 1 ? "word" : "words"}
                </span>
              </div>
            );
          })}
        {kind === "panel" &&
          panelDoc?.containers.map((c, idx) => (
            <div
              key={c.id}
              onClick={() => onJumpToBlock(c.id)}
              className="outline-item"
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontWeight: 550,
                }}
              >
                {panelDoc.format === "webtoon"
                  ? c.title || `Episode ${idx + 1}`
                  : `Page ${idx + 1} (${(idx + 1) % 2 === 1 ? "Odd" : "Even"})`}
              </span>
              <span className="outline-meta">
                {c.panels.length} {c.panels.length === 1 ? "panel" : "panels"}
              </span>
            </div>
          ))}
      </div>
    </aside>
  );
}
