import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  boardActions,
  flattenPanels,
  useBoardStore,
} from "../store/useBoardStore";

export function PanelInspector() {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);

  const entry = useMemo(() => {
    const flat = flattenPanels(project);
    return flat.find((f) => f.panel.id === activePanelId) ?? null;
  }, [project, activePanelId]);

  if (!entry) return null;
  const { panel } = entry;
  const activeScene = project.scenes.find((s) => s.id === entry.sceneId);
  const seconds = (panel.durationFrames / project.fps).toFixed(2);

  return (
    <div className="inspector-section notes-section">
      {/* Scene Management Card */}
      {activeScene && (
        <div className="scene-card">
          <div className="section-toolbar">
            <span className="section-heading">Scene</span>
            <div className="section-actions">
              <button
                type="button"
                className="icon-btn"
                title="Add New Scene After"
                onClick={() => boardActions.addSceneAfterActive()}
              >
                <Plus size={13} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                title="Delete Scene"
                disabled={project.scenes.length <= 1}
                onClick={() => boardActions.deleteScene(activeScene.id)}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>

          <div className="meta-field">
            <label className="field-label">Jump to Scene</label>
            <select
              className="text-input"
              value={activeScene.id}
              onChange={(e) => boardActions.selectScene(e.target.value)}
            >
              {project.scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  SC {s.number} — {s.heading} ({s.panels.length}p)
                </option>
              ))}
            </select>
          </div>

          <div className="meta-row">
            <div className="meta-field">
              <label className="field-label">Scene #</label>
              <input
                type="text"
                className="text-input"
                value={activeScene.number}
                onChange={(e) =>
                  boardActions.updateSceneMeta(activeScene.id, {
                    number: e.target.value,
                  })
                }
              />
            </div>
            <div className="meta-field">
              <label className="field-label">Slugline / Heading</label>
              <input
                type="text"
                className="text-input"
                value={activeScene.heading}
                placeholder="INT. LOCATION - DAY"
                onChange={(e) =>
                  boardActions.updateSceneMeta(activeScene.id, {
                    heading: e.target.value,
                  })
                }
              />
            </div>
          </div>

          {project.scenes.length > 1 && (
            <div className="meta-field">
              <label className="field-label">Assign This Panel to Scene</label>
              <select
                className="text-input"
                value={activeScene.id}
                onChange={(e) =>
                  boardActions.movePanelToScene(panel.id, e.target.value)
                }
              >
                {project.scenes.map((s) => (
                  <option key={s.id} value={s.id}>
                    SC {s.number} — {s.heading}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Panel Details */}
      <span className="section-heading">Panel Notes</span>

      <div className="meta-row">
        <div className="meta-field">
          <label className="field-label">Panel</label>
          <input
            type="text"
            className="text-input"
            value={panel.name}
            onChange={(e) =>
              boardActions.updatePanelMeta(panel.id, { name: e.target.value })
            }
          />
        </div>
        <div className="meta-field">
          <label className="field-label">Duration ({seconds}s)</label>
          <div className="duration-stepper">
            <button
              type="button"
              onClick={() =>
                boardActions.setPanelDuration(
                  panel.id,
                  panel.durationFrames - 12,
                  true
                )
              }
            >
              -12f
            </button>
            <input
              type="number"
              min={4}
              max={2400}
              value={panel.durationFrames}
              onChange={(e) =>
                boardActions.setPanelDuration(
                  panel.id,
                  Number(e.target.value) || 4,
                  true
                )
              }
            />
            <button
              type="button"
              onClick={() =>
                boardActions.setPanelDuration(
                  panel.id,
                  panel.durationFrames + 12,
                  true
                )
              }
            >
              +12f
            </button>
          </div>
        </div>
      </div>

      <div className="meta-field">
        <label className="field-label">Dialogue</label>
        <textarea
          rows={3}
          className="text-area"
          placeholder="Character lines or voiceover..."
          value={panel.dialogue}
          onChange={(e) =>
            boardActions.updatePanelMeta(panel.id, { dialogue: e.target.value })
          }
        />
      </div>

      <div className="meta-field">
        <label className="field-label">Action Notes</label>
        <textarea
          rows={3}
          className="text-area"
          placeholder="Staging, movement, timing beats..."
          value={panel.actionNotes}
          onChange={(e) =>
            boardActions.updatePanelMeta(panel.id, {
              actionNotes: e.target.value,
            })
          }
        />
      </div>

      <div className="meta-field">
        <label className="field-label">Camera Notes</label>
        <input
          type="text"
          className="text-input"
          placeholder="e.g. Slow push-in, pan left..."
          value={panel.cameraNotes}
          onChange={(e) =>
            boardActions.updatePanelMeta(panel.id, {
              cameraNotes: e.target.value,
            })
          }
        />
      </div>
    </div>
  );
}
