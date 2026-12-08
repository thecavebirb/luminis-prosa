import { useEffect, useState } from "react";
import { ArrowUpRight, Ban, GripVertical, Hash, LayoutGrid, Plus, Table2, Trash2 } from "lucide-react";
import { DocumentKind, NovelReports, PlotLane, ScreenplayReports } from "../types/luminis";

interface IndexCardsViewProps {
  kind: DocumentKind;
  screenplayReports: ScreenplayReports | null;
  novelReports: NovelReports | null;
  plotLanes?: PlotLane[];
  cardLanes?: Record<string, string[]>;
  omittedSceneIds?: string[];
  onAddPlotLane?: (name: string) => void;
  onToggleCardLane?: (blockId: string, laneId: string) => void;
  onToggleOmitScene?: (blockId: string) => void;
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
  onOpenCardInPage: (blockId: string) => void;
}

export function IndexCardsView({
  kind,
  screenplayReports,
  novelReports,
  plotLanes = [],
  cardLanes = {},
  omittedSceneIds = [],
  onAddPlotLane,
  onToggleCardLane,
  onToggleOmitScene,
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
  onOpenCardInPage,
}: IndexCardsViewProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [focusNewId, setFocusNewId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [boardMode, setBoardMode] = useState<"cards" | "plot_grid">("cards");
  const [newLaneName, setNewLaneName] = useState("");

  useEffect(() => {
    if (!focusNewId) return;
    const el = document.querySelector(
      `[data-card-title-id="${CSS.escape(focusNewId)}"]`
    ) as HTMLInputElement | null;
    if (el) {
      el.focus();
      el.select();
      setFocusNewId(null);
    }
  }, [focusNewId, screenplayReports, novelReports]);

  const renderPlotGrid = (
    items: Array<{ id: string; title: string; synopsis: string; meta: string }>
  ) => (
    <div className="plot-grid-wrap">
      {onAddPlotLane && (
        <div style={{ display: "flex", gap: 6, marginBottom: 10, maxWidth: 320 }}>
          <input
            className="field-input"
            style={{ height: 28, fontSize: 12 }}
            placeholder="Add plotline swimlane (e.g. Romance, Mystery)..."
            value={newLaneName}
            onChange={(e) => setNewLaneName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newLaneName.trim()) {
                onAddPlotLane(newLaneName.trim());
                setNewLaneName("");
              }
            }}
          />
          <button
            className="tool-btn"
            style={{ height: 28, border: "1px solid var(--border-subtle)" }}
            onClick={() => {
              if (newLaneName.trim()) {
                onAddPlotLane(newLaneName.trim());
                setNewLaneName("");
              }
            }}
          >
            <Plus size={12} />
            <span>Lane</span>
          </button>
        </div>
      )}

      <div className="plot-grid-scroll">
        <table className="plot-grid-table">
          <thead>
            <tr>
              <th className="plot-lane-col">Plotline</th>
              {items.map((item, idx) => (
                <th key={item.id} className="plot-scene-col">
                  <button
                    className="plot-scene-head-btn"
                    onClick={() => onOpenCardInPage(item.id)}
                    title={item.synopsis || item.title}
                  >
                    <span className="plot-scene-idx">{idx + 1}.</span>
                    <span className="plot-scene-title">{item.title}</span>
                    <span className="plot-scene-meta">{item.meta}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plotLanes.map((lane) => (
              <tr key={lane.id}>
                <td className="plot-lane-label">
                  <span className="plot-lane-dot" style={{ background: lane.color }} />
                  <span>{lane.name}</span>
                </td>
                {items.map((item) => {
                  const active = (cardLanes[item.id] ?? []).includes(lane.id);
                  return (
                    <td key={`${lane.id}-${item.id}`} className="plot-cell">
                      <button
                        className={`plot-cell-btn ${active ? "active" : ""}`}
                        style={
                          active
                            ? {
                                background: `${lane.color}22`,
                                borderColor: lane.color,
                                color: "var(--text-primary)",
                              }
                            : undefined
                        }
                        onClick={() => onToggleCardLane?.(item.id, lane.id)}
                        title={
                          active
                            ? `Remove ${lane.name} from ${item.title}`
                            : `Assign ${lane.name} to ${item.title}`
                        }
                      >
                        {active ? (
                          <span className="plot-cell-chip">
                            <span className="plot-lane-dot" style={{ background: lane.color }} />
                            <span>{item.synopsis ? item.synopsis.slice(0, 34) : "Beat"}</span>
                          </span>
                        ) : (
                          <span style={{ opacity: 0.25 }}>+</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  if (kind === "screenplay") {
    const cards = screenplayReports?.cards ?? [];
    const omittedSet = new Set(omittedSceneIds);
    const handleAdd = (afterId?: string) => {
      const id = onAddScreenplayScene(afterId);
      if (id) setFocusNewId(id);
    };

    return (
      <div className="cards-stage">
        <div className="cards-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div className="segmented">
              <button
                className={boardMode === "cards" ? "active" : ""}
                onClick={() => setBoardMode("cards")}
              >
                <LayoutGrid size={12} />
                <span>Cards</span>
              </button>
              <button
                className={boardMode === "plot_grid" ? "active" : ""}
                onClick={() => setBoardMode("plot_grid")}
              >
                <Table2 size={12} />
                <span>Plot Grid</span>
              </button>
            </div>
            <button className="primary-btn" onClick={() => handleAdd()}>
              <Plus size={14} />
              <span>Add Scene Card</span>
            </button>
            <button className="tool-btn" onClick={onRenumberScreenplayScenes}>
              <Hash size={13} />
              <span>Renumber Scenes</span>
            </button>
          </div>
          <span className="kbd-hint">
            {cards.length} {cards.length === 1 ? "scene" : "scenes"} · drag handle to reorder
          </span>
        </div>

        {boardMode === "plot_grid" ? (
          renderPlotGrid(
            cards.map((c) => ({
              id: c.block_id,
              title: c.heading,
              synopsis: c.synopsis,
              meta: `p.${c.page} · ${c.word_count}w`,
            }))
          )
        ) : (
        <div className="cards-grid">
          {cards.map((card, idx) => (
            <div
              key={card.block_id}
              className={`index-card ${dragOverId === card.block_id ? "drag-over" : ""}`}
              draggable
              onDragStart={(e) => {
                const activeTag = document.activeElement?.tagName;
                if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
                  e.preventDefault();
                  return;
                }
                setDraggingId(card.block_id);
              }}
              onDragOver={(e) => {
                if (draggingId && draggingId !== card.block_id) {
                  e.preventDefault();
                  setDragOverId(card.block_id);
                }
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggingId && draggingId !== card.block_id) {
                  onReorderScreenplayScene(draggingId, card.block_id);
                }
                setDraggingId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDragOverId(null);
              }}
              onDoubleClick={() => onOpenCardInPage(card.block_id)}
            >
              <div className="index-card-top">
                <GripVertical
                  size={13}
                  style={{ opacity: 0.45, flexShrink: 0, cursor: "grab" }}
                />
                <span className="index-card-badge">
                  {card.scene_number ? `#${card.scene_number}` : `${idx + 1}.`}
                </span>
                <input
                  data-card-title-id={card.block_id}
                  className="index-card-title-input"
                  style={{ textTransform: "uppercase" }}
                  defaultValue={card.heading}
                  placeholder="INT. LOCATION - DAY"
                  onBlur={(e) => {
                    if (e.target.value !== card.heading) {
                      onUpdateScreenplayHeading(card.block_id, e.target.value);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                />
                <span className="index-card-badge">p.{card.page}</span>
              </div>

              <textarea
                className="index-card-synopsis"
                placeholder="Outline what happens in this scene (= Synopsis)..."
                defaultValue={card.synopsis}
                onBlur={(e) => {
                  if (e.target.value !== card.synopsis) {
                    onUpdateSynopsis(card.block_id, e.target.value);
                  }
                }}
              />

              <div className="index-card-foot">
                <span>
                  {card.int_ext} · {card.time_of_day} · {card.word_count}w
                </span>
                <div className="index-card-actions">
                  {onToggleOmitScene && (
                    <button
                      className="icon-btn"
                      style={{
                        height: 22,
                        padding: "0 5px",
                        color: omittedSet.has(card.block_id) ? "var(--danger)" : undefined,
                      }}
                      title={
                        omittedSet.has(card.block_id)
                          ? "Restore Omitted Scene"
                          : "Mark Scene OMITTED (Revision Mode)"
                      }
                      aria-label={
                        omittedSet.has(card.block_id)
                          ? "Restore Omitted Scene"
                          : "Mark Scene OMITTED (Revision Mode)"
                      }
                      onClick={() => onToggleOmitScene(card.block_id)}
                    >
                      <Ban size={12} />
                    </button>
                  )}
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 5px" }}
                    title="Insert Scene After" aria-label="Insert Scene After"
                    onClick={() => handleAdd(card.block_id)}
                  >
                    <Plus size={12} />
                  </button>
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 6px" }}
                    title="Write Scene in Page View" aria-label="Write Scene in Page View"
                    onClick={() => onOpenCardInPage(card.block_id)}
                  >
                    <ArrowUpRight size={12} />
                  </button>
                  <button
                    className="icon-btn"
                    style={{ height: 22, padding: "0 5px", color: "var(--danger)" }}
                    title="Delete Scene" aria-label="Delete Scene"
                    onClick={() => {
                      if (card.word_count > 10 && confirmDeleteId !== card.block_id) {
                        setConfirmDeleteId(card.block_id);
                      } else {
                        setConfirmDeleteId(null);
                        onDeleteScreenplayScene(card.block_id);
                      }
                    }}
                  >
                    {confirmDeleteId === card.block_id ? (
                      <span style={{ fontSize: 10.5 }}>Confirm?</span>
                    ) : (
                      <Trash2 size={12} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}

          <button className="index-card-add-ghost" onClick={() => handleAdd()}>
            <Plus size={18} />
            <span>Add Scene Card</span>
          </button>
        </div>
        )}
      </div>
    );
  }

  const cards = novelReports?.cards ?? [];
  const handleAddNovel = (cardKind: "chapter" | "scene", afterId?: string) => {
    const id = onAddNovelCard(cardKind, afterId);
    if (id) setFocusNewId(id);
  };

  return (
    <div className="cards-stage">
      <div className="cards-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="segmented">
            <button
              className={boardMode === "cards" ? "active" : ""}
              onClick={() => setBoardMode("cards")}
            >
              <LayoutGrid size={12} />
              <span>Cards</span>
            </button>
            <button
              className={boardMode === "plot_grid" ? "active" : ""}
              onClick={() => setBoardMode("plot_grid")}
            >
              <Table2 size={12} />
              <span>Plot Grid</span>
            </button>
          </div>
          <button className="primary-btn" onClick={() => handleAddNovel("chapter")}>
            <Plus size={14} />
            <span>Add Chapter</span>
          </button>
          <button className="tool-btn" onClick={() => handleAddNovel("scene")}>
            <Plus size={14} />
            <span>Add Scene</span>
          </button>
        </div>
        <span className="kbd-hint">
          {novelReports?.chapter_count ?? 0}{" "}
          {(novelReports?.chapter_count ?? 0) === 1 ? "chapter" : "chapters"} ·{" "}
          {novelReports?.scene_count ?? 0}{" "}
          {(novelReports?.scene_count ?? 0) === 1 ? "scene" : "scenes"} · drag handle to
          reorder
        </span>
      </div>

      {boardMode === "plot_grid" ? (
        renderPlotGrid(
          cards.map((c) => ({
            id: c.block_id,
            title: c.title,
            synopsis: c.synopsis,
            meta: `${c.word_count}w`,
          }))
        )
      ) : (
      <div className="cards-grid">
        {cards.map((card) => (
          <div
            key={card.block_id}
            className={`index-card ${card.kind === "chapter" ? "is-chapter-card" : ""} ${
              dragOverId === card.block_id ? "drag-over" : ""
            }`}
            draggable
            onDragStart={(e) => {
              const activeTag = document.activeElement?.tagName;
              if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
                e.preventDefault();
                return;
              }
              setDraggingId(card.block_id);
            }}
            onDragOver={(e) => {
              if (draggingId && draggingId !== card.block_id) {
                e.preventDefault();
                setDragOverId(card.block_id);
              }
            }}
            onDragLeave={() => setDragOverId(null)}
            onDrop={(e) => {
              e.preventDefault();
              if (draggingId && draggingId !== card.block_id) {
                onReorderNovelSection(draggingId, card.block_id);
              }
              setDraggingId(null);
              setDragOverId(null);
            }}
            onDragEnd={() => {
              setDraggingId(null);
              setDragOverId(null);
            }}
            onDoubleClick={() => onOpenCardInPage(card.block_id)}
          >
            <div className="index-card-top">
              <GripVertical
                size={13}
                style={{ opacity: 0.45, flexShrink: 0, cursor: "grab" }}
              />
              <input
                data-card-title-id={card.block_id}
                className="index-card-title-input"
                defaultValue={card.title}
                placeholder={card.kind === "chapter" ? "Chapter Title" : "Scene Title"}
                onBlur={(e) => {
                  if (e.target.value !== card.title) {
                    onUpdateNovelTitle(card.block_id, e.target.value);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                }}
              />
              <span className="index-card-badge">{card.kind}</span>
            </div>

            <textarea
              className="index-card-synopsis"
              placeholder={
                card.preview
                  ? `Preview: ${card.preview}`
                  : "Outline chapter/scene beat (<!-- synopsis: ... -->)..."
              }
              defaultValue={card.synopsis}
              onBlur={(e) => {
                if (e.target.value !== card.synopsis) {
                  onUpdateSynopsis(card.block_id, e.target.value);
                }
              }}
            />

            <div className="index-card-foot">
              <span>{card.word_count} words</span>
              <div className="index-card-actions">
                <button
                  className="icon-btn"
                  style={{ height: 22, padding: "0 5px" }}
                  title="Insert Scene After" aria-label="Insert Scene After"
                  onClick={() => handleAddNovel("scene", card.block_id)}
                >
                  <Plus size={12} />
                </button>
                <button
                  className="icon-btn"
                  style={{ height: 22, padding: "0 6px" }}
                  title="Write in Page View" aria-label="Write in Page View"
                  onClick={() => onOpenCardInPage(card.block_id)}
                >
                  <ArrowUpRight size={12} />
                </button>
                <button
                  className="icon-btn"
                  style={{ height: 22, padding: "0 5px", color: "var(--danger)" }}
                  title="Delete Card" aria-label="Delete Card"
                  onClick={() => {
                    if (card.word_count > 10 && confirmDeleteId !== card.block_id) {
                      setConfirmDeleteId(card.block_id);
                    } else {
                      setConfirmDeleteId(null);
                      onDeleteNovelCard(card.block_id);
                    }
                  }}
                >
                  {confirmDeleteId === card.block_id ? (
                    <span style={{ fontSize: 10.5 }}>Confirm?</span>
                  ) : (
                    <Trash2 size={12} />
                  )}
                </button>
              </div>
            </div>
          </div>
        ))}

        <div className="index-card-add-ghost-group">
          <button
            className="index-card-add-ghost"
            onClick={() => handleAddNovel("chapter")}
          >
            <Plus size={18} />
            <span>Add Chapter</span>
          </button>
          <button
            className="index-card-add-ghost"
            onClick={() => handleAddNovel("scene")}
          >
            <Plus size={18} />
            <span>Add Scene</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
