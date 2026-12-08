import {
  BarChart3,
  Columns2,
  Download,
  LayoutGrid,
  PanelLeft,
  PanelRight,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { OpenDocumentTab, ViewMode } from "../types/luminis";
import { QuillLogo } from "./QuillLogo";

interface HeaderBarProps {
  tabs: OpenDocumentTab[];
  activeTab: OpenDocumentTab | null;
  viewMode: ViewMode;
  splitActive: boolean;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  updateAvailable?: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onOpenNewModal: () => void;
  onViewModeChange: (m: ViewMode) => void;
  onToggleSplit: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onOpenExport: () => void;
}

export function HeaderBar({
  tabs,
  activeTab,
  viewMode,
  splitActive,
  leftSidebarOpen,
  rightSidebarOpen,
  updateAvailable = false,
  onSelectTab,
  onCloseTab,
  onOpenNewModal,
  onViewModeChange,
  onToggleSplit,
  onOpenInsights,
  onOpenSettings,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onOpenExport,
}: HeaderBarProps) {
  return (
    <header className="header-bar">
      <div className="header-left">
        <div className="brand-mark">
          <QuillLogo size={16} />
          <span>Luminis Prosa</span>
        </div>

        {activeTab && (
          <button
            className={`icon-btn ${leftSidebarOpen ? "active" : ""}`}
            onClick={onToggleLeftSidebar}
            title="Toggle Navigator"
            aria-label="Toggle Navigator"
          >
            <PanelLeft size={15} />
          </button>
        )}

        <div className="tab-strip" role="tablist" aria-label="Open documents">
          {tabs.map((tab) => (
            <div
              key={tab.tabId}
              className={`doc-tab ${tab.tabId === activeTab?.tabId ? "active" : ""}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab.tabId === activeTab?.tabId}
                className="doc-tab-trigger"
                onClick={() => onSelectTab(tab.tabId)}
                title={tab.path ?? tab.title}
              >
                {tab.dirty && <span className="dirty-dot" aria-hidden="true" />}
                <span className="doc-tab-title">{tab.title}</span>
              </button>
              <button
                type="button"
                className="tab-close"
                onClick={() => onCloseTab(tab.tabId)}
                aria-label={`Close ${tab.title}`}
                title={`Close ${tab.title}`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            className="tab-new-btn"
            onClick={onOpenNewModal}
            title="New or Open Document"
            aria-label="New or Open Document"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {activeTab && (
        <div className="header-center">
          <div
            className="segmented segmented-sliding"
            aria-label="View Mode"
            style={
              {
                "--seg-count": 3,
                "--seg-idx": viewMode === "page" ? 0 : viewMode === "cards" ? 1 : 2,
              } as React.CSSProperties
            }
          >
            <span className="segmented-thumb" aria-hidden="true" />
            <button
              className={viewMode === "page" ? "active" : ""}
              onClick={() => onViewModeChange("page")}
            >
              Page
            </button>
            <button
              className={viewMode === "cards" ? "active" : ""}
              onClick={() => onViewModeChange("cards")}
            >
              <LayoutGrid size={12} />
              <span>Cards</span>
            </button>
            <button
              className={viewMode === "cover" ? "active" : ""}
              onClick={() => onViewModeChange("cover")}
            >
              {activeTab.kind === "screenplay" || activeTab.kind === "panel"
                ? "Title"
                : "Cover"}
            </button>
          </div>
        </div>
      )}

      <div className="header-right">
        {activeTab && (
          <>
            <button
              className={`icon-btn ${splitActive ? "active" : ""}`}
              onClick={onToggleSplit}
              title="Split Editor (Ctrl+\)"
              aria-label="Toggle Split Editor"
            >
              <Columns2 size={15} />
            </button>
            <button
              className="icon-btn"
              onClick={onOpenInsights}
              title="Manuscript Insights (Reports, Pacing & Echoes)"
              aria-label="Open Manuscript Insights"
            >
              <BarChart3 size={15} />
            </button>
          </>
        )}
        <button
          className="icon-btn icon-btn-badged"
          onClick={onOpenSettings}
          title={
            updateAvailable
              ? "Studio Settings · Update Available"
              : "Studio & Document Controls (Theme, Sprint, Updates)"
          }
          aria-label="Open Studio Settings"
        >
          <SlidersHorizontal size={15} />
          {updateAvailable && <span className="icon-btn-dot" aria-hidden="true" />}
        </button>
        {activeTab && (
          <>
            <button className="primary-btn" onClick={onOpenExport} title="Compile & Export">
              <Download size={14} />
              <span className="btn-label-optional">Export</span>
            </button>
            <button
              className={`icon-btn ${rightSidebarOpen ? "active" : ""}`}
              onClick={onToggleRightSidebar}
              title="Toggle Companion Inspector"
              aria-label="Toggle Companion Inspector"
            >
              <PanelRight size={15} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
