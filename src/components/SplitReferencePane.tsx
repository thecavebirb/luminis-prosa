import {
  ArrowUpRight,
  Columns2,
  LayoutGrid,
  Rows2,
  X,
} from "lucide-react";
import {
  InlineRun,
  NovelDoc,
  NovelReports,
  OpenDocumentTab,
  PanelScriptDoc,
  ScreenplayDoc,
  ScreenplayReports,
  SplitContentMode,
  SplitMode,
} from "../types/luminis";
import { IndexCardsView } from "./IndexCardsView";

interface SplitReferencePaneProps {
  splitMode: SplitMode;
  contentMode: SplitContentMode;
  splitTabId: string | null;
  activeTab: OpenDocumentTab;
  tabs: OpenDocumentTab[];
  screenplayReports: ScreenplayReports | null;
  novelReports: NovelReports | null;
  onChangeContentMode: (mode: SplitContentMode) => void;
  onChangeSplitTabId: (tabId: string) => void;
  onToggleOrientation: () => void;
  onClose: () => void;
  onJumpToBlock: (blockId: string) => void;
  onSwitchToTab: (tabId: string) => void;
  onUpdateSynopsis: (blockId: string, synopsis: string) => void;
  onUpdateScreenplayHeading: (blockId: string, heading: string) => void;
  onUpdateNovelTitle: (blockId: string, title: string) => void;
  onAddScreenplayScene: (afterBlockId?: string) => string | null;
  onDeleteScreenplayScene: (blockId: string) => void;
  onRenumberScreenplayScenes: () => void;
  onAddNovelCard: (cardKind: "chapter" | "scene", afterBlockId?: string) => string | null;
  onDeleteNovelCard: (blockId: string) => void;
  onReorderScreenplayScene: (fromId: string, toId: string) => void;
  onReorderNovelSection: (fromId: string, toId: string) => void;
}

function runsToPlain(runs: InlineRun[]): string {
  return runs
    .filter((r): r is Extract<InlineRun, { kind: "text" }> => r.kind === "text")
    .map((r) => r.text)
    .join("");
}

function ReferenceDocumentReader({
  tab,
  isSameDoc,
  onJumpToBlock,
}: {
  tab: OpenDocumentTab;
  isSameDoc: boolean;
  onJumpToBlock: (blockId: string) => void;
}) {
  if (tab.kind === "screenplay") {
    const sp = tab.doc as ScreenplayDoc;
    return (
      <div className="split-reader-page split-reader-screenplay">
        {sp.blocks.map((b) => {
          if (b.type === "boneyard" || b.type === "page_break") return null;
          if (b.type === "section") {
            return (
              <div key={b.id} className="split-sp-section">
                {"#".repeat(b.depth)} {b.text}
              </div>
            );
          }
          if (b.type === "synopsis") {
            return (
              <div key={b.id} className="split-sp-synopsis">
                = {b.text}
              </div>
            );
          }
          if (b.type === "scene_heading") {
            return (
              <div
                key={b.id}
                className={`split-sp-heading ${isSameDoc ? "clickable" : ""}`}
                onClick={isSameDoc ? () => onJumpToBlock(b.id) : undefined}
                title={isSameDoc ? "Click to jump in main editor" : undefined}
              >
                {b.scene_number ? `${b.scene_number}. ` : ""}
                {runsToPlain(b.runs).toUpperCase()}
              </div>
            );
          }
          if (b.type === "character") {
            return (
              <div key={b.id} className="split-sp-character">
                {b.name.toUpperCase()}
                {b.extension ? ` (${b.extension.toUpperCase()})` : ""}
              </div>
            );
          }
          if (b.type === "parenthetical") {
            return (
              <div key={b.id} className="split-sp-paren">
                {runsToPlain(b.runs)}
              </div>
            );
          }
          if (b.type === "dialogue") {
            return (
              <div key={b.id} className="split-sp-dialogue">
                {runsToPlain(b.runs)}
              </div>
            );
          }
          if (b.type === "dual_dialogue") {
            return (
              <div key={b.id} className="split-sp-dual">
                <div>
                  {b.left.map((cb) => (
                    <div key={cb.id}>
                      {cb.type === "character" ? cb.name.toUpperCase() : runsToPlain(cb.runs)}
                    </div>
                  ))}
                </div>
                <div>
                  {b.right.map((cb) => (
                    <div key={cb.id}>
                      {cb.type === "character" ? cb.name.toUpperCase() : runsToPlain(cb.runs)}
                    </div>
                  ))}
                </div>
              </div>
            );
          }
          if (b.type === "transition") {
            return (
              <div key={b.id} className="split-sp-transition">
                {runsToPlain(b.runs).toUpperCase()}
              </div>
            );
          }
          return (
            <div
              key={b.id}
              className={`split-sp-action ${isSameDoc ? "clickable" : ""}`}
              onClick={isSameDoc ? () => onJumpToBlock(b.id) : undefined}
            >
              {runsToPlain(b.runs)}
            </div>
          );
        })}
      </div>
    );
  }

  if (tab.kind === "panel") {
    const pn = tab.doc as PanelScriptDoc;
    return (
      <div className="split-reader-page split-reader-novel">
        {pn.containers.map((c, ci) => (
          <div key={c.id} style={{ marginBottom: 18 }}>
            <h3
              className={`split-nv-scene ${isSameDoc ? "clickable" : ""}`}
              onClick={isSameDoc ? () => onJumpToBlock(c.id) : undefined}
            >
              {pn.format === "webtoon" ? c.title || `EPISODE ${ci + 1}` : `PAGE ${ci + 1}`}
            </h3>
            {c.panels.map((p, pi) => (
              <div key={p.id} style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  PANEL {pi + 1} [{p.shot}]
                </div>
                {p.visual && <div style={{ fontSize: 12.5 }}>{p.visual}</div>}
                {p.lines.map((l) => (
                  <div key={l.id} style={{ fontSize: 12, color: "var(--text-secondary)", paddingLeft: 10 }}>
                    <strong>{l.kind === "dialogue" ? l.character : l.kind.toUpperCase()}:</strong>{" "}
                    {l.text}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  const nv = tab.doc as NovelDoc;
  return (
    <div className="split-reader-page split-reader-novel">
      {nv.blocks.map((b) => {
        if (b.type === "boneyard") return null;
        if (b.type === "chapter_heading") {
          return (
            <h2
              key={b.id}
              className={`split-nv-chapter ${isSameDoc ? "clickable" : ""}`}
              onClick={isSameDoc ? () => onJumpToBlock(b.id) : undefined}
              title={isSameDoc ? "Click to jump in main editor" : undefined}
            >
              {b.text}
            </h2>
          );
        }
        if (b.type === "scene_heading") {
          return (
            <h3
              key={b.id}
              className={`split-nv-scene ${isSameDoc ? "clickable" : ""}`}
              onClick={isSameDoc ? () => onJumpToBlock(b.id) : undefined}
              title={isSameDoc ? "Click to jump in main editor" : undefined}
            >
              {b.text}
            </h3>
          );
        }
        if (b.type === "scene_break") {
          return (
            <div key={b.id} className="split-nv-break">
              * * *
            </div>
          );
        }
        if (b.type === "block_quote") {
          return (
            <blockquote key={b.id} className="split-nv-quote">
              {runsToPlain(b.runs)}
            </blockquote>
          );
        }
        return (
          <p
            key={b.id}
            className={`split-nv-para ${isSameDoc ? "clickable" : ""}`}
            onClick={isSameDoc ? () => onJumpToBlock(b.id) : undefined}
          >
            {runsToPlain(b.runs)}
          </p>
        );
      })}
    </div>
  );
}

export function SplitReferencePane({
  splitMode,
  contentMode,
  splitTabId,
  activeTab,
  tabs,
  screenplayReports,
  novelReports,
  onChangeContentMode,
  onChangeSplitTabId,
  onToggleOrientation,
  onClose,
  onJumpToBlock,
  onSwitchToTab,
  onUpdateSynopsis,
  onUpdateScreenplayHeading,
  onUpdateNovelTitle,
  onAddScreenplayScene,
  onDeleteScreenplayScene,
  onRenumberScreenplayScenes,
  onAddNovelCard,
  onDeleteNovelCard,
  onReorderScreenplayScene,
  onReorderNovelSection,
}: SplitReferencePaneProps) {
  const otherTabs = tabs.filter((t) => t.tabId !== activeTab.tabId);
  const selectedTab =
    contentMode === "tab"
      ? tabs.find((t) => t.tabId === splitTabId) ?? otherTabs[0] ?? activeTab
      : activeTab;

  return (
    <section className="split-pane" aria-label="Split Reference Pane">
      <div className="split-pane-header">
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <div className="segmented">
            <button
              className={contentMode === "same_doc" ? "active" : ""}
              onClick={() => onChangeContentMode("same_doc")}
              title="Read another part of the current document"
            >
              Same Doc
            </button>
            <button
              className={contentMode === "cards" ? "active" : ""}
              onClick={() => onChangeContentMode("cards")}
              title="Keep Index Cards visible beside your draft"
            >
              <LayoutGrid size={11} />
              <span>Cards</span>
            </button>
            {otherTabs.length > 0 && (
              <button
                className={contentMode === "tab" ? "active" : ""}
                onClick={() => {
                  onChangeContentMode("tab");
                  if (!splitTabId || splitTabId === activeTab.tabId) {
                    onChangeSplitTabId(otherTabs[0].tabId);
                  }
                }}
                title="View another open tab side by side"
              >
                Other Tab
              </button>
            )}
          </div>

          {contentMode === "tab" && otherTabs.length > 0 && (
            <select
              className="split-tab-select"
              value={selectedTab.tabId}
              onChange={(e) => onChangeSplitTabId(e.target.value)}
            >
              {otherTabs.map((t) => (
                <option key={t.tabId} value={t.tabId}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
          {contentMode === "tab" && selectedTab.tabId !== activeTab.tabId && (
            <button
              className="icon-btn"
              onClick={() => onSwitchToTab(selectedTab.tabId)}
              title="Open this tab in the main editor" aria-label="Open this tab in the main editor"
            >
              <ArrowUpRight size={13} />
            </button>
          )}
          <button
            className="icon-btn"
            onClick={onToggleOrientation}
            title={
              splitMode === "vertical"
                ? "Switch to Horizontal (Stacked) Split"
                : "Switch to Vertical (Side-by-Side) Split"
            }
            aria-label={
              splitMode === "vertical"
                ? "Switch to Horizontal (Stacked) Split"
                : "Switch to Vertical (Side-by-Side) Split"
            }
          >
            {splitMode === "vertical" ? <Rows2 size={13} /> : <Columns2 size={13} />}
          </button>
          <button className="icon-btn" onClick={onClose} title="Close Split Pane" aria-label="Close Split Pane">
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="split-pane-body">
        {contentMode === "cards" ? (
          <IndexCardsView
            kind={activeTab.kind}
            screenplayReports={screenplayReports}
            novelReports={novelReports}
            onUpdateSynopsis={onUpdateSynopsis}
            onUpdateScreenplayHeading={onUpdateScreenplayHeading}
            onUpdateNovelTitle={onUpdateNovelTitle}
            onAddScreenplayScene={onAddScreenplayScene}
            onDeleteScreenplayScene={onDeleteScreenplayScene}
            onRenumberScreenplayScenes={onRenumberScreenplayScenes}
            onAddNovelCard={onAddNovelCard}
            onDeleteNovelCard={onDeleteNovelCard}
            onReorderScreenplayScene={onReorderScreenplayScene}
            onReorderNovelSection={onReorderNovelSection}
            onOpenCardInPage={onJumpToBlock}
          />
        ) : (
          <ReferenceDocumentReader
            tab={selectedTab}
            isSameDoc={selectedTab.tabId === activeTab.tabId}
            onJumpToBlock={onJumpToBlock}
          />
        )}
      </div>
    </section>
  );
}
