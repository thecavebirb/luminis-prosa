import { useMemo } from "react";
import { Diamond, RotateCcw, Trash2, Video } from "lucide-react";
import { evaluatePanelCamera, findExactKeyframe } from "../canvas";
import {
  boardActions,
  flattenPanels,
  useBoardStore,
} from "../store/useBoardStore";
import type { CameraEasing, CameraPose } from "../types/board";

export function CameraInspector() {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);
  const playheadFrame = useBoardStore((s) => s.playheadFrame);
  const cameraViewMode = useBoardStore((s) => s.cameraViewMode);

  const entry = useMemo(() => {
    const flat = flattenPanels(project);
    return flat.find((f) => f.panel.id === activePanelId) ?? null;
  }, [project, activePanelId]);

  if (!entry) return null;
  const { panel, startFrame } = entry;
  const localFrame = Math.max(
    0,
    Math.min(panel.durationFrames - 1, playheadFrame - startFrame)
  );
  const pose = evaluatePanelCamera(panel, localFrame);
  const exactKf = findExactKeyframe(panel, localFrame);
  const sortedKfs = [...panel.cameraKeyframes].sort(
    (a, b) => a.frame - b.frame
  );

  const setPose = (patch: Partial<CameraPose>, recordHistory = false) => {
    boardActions.upsertCameraKeyframe(
      panel.id,
      localFrame,
      { ...pose, ...patch },
      exactKf?.easing ?? "linear",
      recordHistory
    );
  };

  const applyPresetMove = (
    kind: "pushIn" | "pullOut" | "panRight" | "panLeft"
  ) => {
    const lastFrame = Math.max(1, panel.durationFrames - 1);
    boardActions.resetPanelCamera(panel.id);
    if (kind === "pushIn") {
      boardActions.upsertCameraKeyframe(
        panel.id,
        0,
        { x: 0, y: 0, zoom: 1, rotationDeg: 0 },
        "linear",
        true
      );
      boardActions.upsertCameraKeyframe(
        panel.id,
        lastFrame,
        { x: 0, y: 0, zoom: 1.25, rotationDeg: 0 },
        "linear",
        true
      );
    } else if (kind === "pullOut") {
      boardActions.upsertCameraKeyframe(
        panel.id,
        0,
        { x: 0, y: 0, zoom: 1.25, rotationDeg: 0 },
        "linear",
        true
      );
      boardActions.upsertCameraKeyframe(
        panel.id,
        lastFrame,
        { x: 0, y: 0, zoom: 1, rotationDeg: 0 },
        "linear",
        true
      );
    } else if (kind === "panRight") {
      boardActions.upsertCameraKeyframe(
        panel.id,
        0,
        { x: -160, y: 0, zoom: 1.2, rotationDeg: 0 },
        "linear",
        true
      );
      boardActions.upsertCameraKeyframe(
        panel.id,
        lastFrame,
        { x: 160, y: 0, zoom: 1.2, rotationDeg: 0 },
        "linear",
        true
      );
    } else {
      boardActions.upsertCameraKeyframe(
        panel.id,
        0,
        { x: 160, y: 0, zoom: 1.2, rotationDeg: 0 },
        "linear",
        true
      );
      boardActions.upsertCameraKeyframe(
        panel.id,
        lastFrame,
        { x: -160, y: 0, zoom: 1.2, rotationDeg: 0 },
        "linear",
        true
      );
    }
  };

  return (
    <div className="inspector-section">
      <div className="section-toolbar">
        <span className="section-heading">
          Camera · f{localFrame}/{panel.durationFrames}
        </span>
        <div className="section-actions">
          <button
            type="button"
            className={`icon-btn ${cameraViewMode === "camera" ? "is-active-icon" : ""}`}
            title="Toggle Camera View Preview (Tab)"
            onClick={() => boardActions.toggleCameraViewMode()}
          >
            <Video size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Reset Panel Camera"
            onClick={() => boardActions.resetPanelCamera(panel.id)}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <button
        type="button"
        className={`cam-kf-cta ${exactKf ? "is-keyed" : ""}`}
        onClick={() => {
          if (exactKf) {
            boardActions.deleteCameraKeyframe(panel.id, exactKf.id);
          } else {
            boardActions.upsertCameraKeyframe(
              panel.id,
              localFrame,
              pose,
              "linear",
              true
            );
          }
        }}
      >
        <Diamond size={12} />
        <span>
          {exactKf
            ? `Remove Keyframe at f${localFrame}`
            : `Add Keyframe at f${localFrame}`}
        </span>
      </button>

      <div className="cam-sliders">
        <div className="cam-slider-row">
          <span className="field-label">Pan X</span>
          <input
            type="range"
            min={-600}
            max={600}
            value={Math.round(pose.x)}
            onChange={(e) => setPose({ x: Number(e.target.value) }, false)}
          />
          <span className="field-val">{Math.round(pose.x)}</span>
        </div>

        <div className="cam-slider-row">
          <span className="field-label">Pan Y</span>
          <input
            type="range"
            min={-360}
            max={360}
            value={Math.round(pose.y)}
            onChange={(e) => setPose({ y: Number(e.target.value) }, false)}
          />
          <span className="field-val">{Math.round(pose.y)}</span>
        </div>

        <div className="cam-slider-row">
          <span className="field-label">Zoom</span>
          <input
            type="range"
            min={40}
            max={300}
            value={Math.round(pose.zoom * 100)}
            onChange={(e) =>
              setPose({ zoom: Number(e.target.value) / 100 }, false)
            }
          />
          <span className="field-val">{Math.round(pose.zoom * 100)}%</span>
        </div>

        <div className="cam-slider-row">
          <span className="field-label">Tilt</span>
          <input
            type="range"
            min={-45}
            max={45}
            value={Math.round(pose.rotationDeg)}
            onChange={(e) =>
              setPose({ rotationDeg: Number(e.target.value) }, false)
            }
          />
          <span className="field-val">{Math.round(pose.rotationDeg)}°</span>
        </div>
      </div>

      <div className="cam-presets">
        <span className="field-label">Quick Linear Moves</span>
        <div className="cam-preset-grid">
          <button type="button" onClick={() => applyPresetMove("pushIn")}>
            Push In
          </button>
          <button type="button" onClick={() => applyPresetMove("pullOut")}>
            Pull Out
          </button>
          <button type="button" onClick={() => applyPresetMove("panRight")}>
            Pan Right
          </button>
          <button type="button" onClick={() => applyPresetMove("panLeft")}>
            Pan Left
          </button>
        </div>
      </div>

      <div className="cam-kf-list-wrap">
        <span className="field-label">Keyframes ({sortedKfs.length})</span>
        {sortedKfs.length === 0 ? (
          <div className="cam-empty">
            No keyframes yet. Select Camera (C) or drag a slider above.
          </div>
        ) : (
          <div className="cam-kf-list">
            {sortedKfs.map((kf) => {
              const isCurrent = kf.frame === localFrame;
              return (
                <div
                  key={kf.id}
                  className={`cam-kf-row ${isCurrent ? "is-current" : ""}`}
                  onClick={() =>
                    boardActions.setPlayheadFrame(startFrame + kf.frame, true)
                  }
                >
                  <Diamond size={11} className="kf-diamond-icon" />
                  <span className="kf-frame">f{kf.frame}</span>
                  <span className="kf-summary">
                    {Math.round(kf.zoom * 100)}%
                    {kf.x !== 0 || kf.y !== 0
                      ? ` (${Math.round(kf.x)},${Math.round(kf.y)})`
                      : ""}
                  </span>
                  <select
                    className="kf-easing-select"
                    value={kf.easing}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      boardActions.updateCameraKeyframeEasing(
                        panel.id,
                        kf.id,
                        e.target.value as CameraEasing
                      )
                    }
                  >
                    <option value="linear">Linear</option>
                    <option value="easeInOut">In-Out</option>
                    <option value="easeIn">In</option>
                    <option value="easeOut">Out</option>
                    <option value="hold">Hold</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Delete Keyframe"
                    onClick={(e) => {
                      e.stopPropagation();
                      boardActions.deleteCameraKeyframe(panel.id, kf.id);
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
