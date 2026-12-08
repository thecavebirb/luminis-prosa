import { useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Music,
  PanelBottomClose,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  Unlock,
} from "lucide-react";
import { evaluatePanelCamera } from "../canvas";
import { ContextMenu, type ContextMenuEntry } from "../components/ContextMenu";
import {
  boardActions,
  createId,
  findPanelAtFrame,
  flattenPanels,
  formatTimecode,
  getTotalFrames,
  useBoardStore,
} from "../store/useBoardStore";
import type { CameraEasing } from "../types/board";
import { PanelClipThumbnail } from "./PanelClipThumbnail";

const SCENE_COLORS = ["#3b82f6", "#14b8a6", "#a855f7", "#f59e0b", "#ec4899"];

/**
 * Shared horizontal lead-in (px) so Frame 0's playhead head & keyframe diamonds
 * align pixel-perfectly with the ruler without being clipped at x = 0.
 */
const TIMELINE_PAD_LEFT = 14;

type TimelineContextMenuState = {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
} | null;

async function decodeAudioPeaks(
  file: File,
  fps: number
): Promise<{ durationFrames: number; peaks: number[]; objectUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  const arrayBuf = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuf);
    const durationFrames = Math.max(12, Math.round(decoded.duration * fps));
    const channel = decoded.getChannelData(0);
    const sampleCount = Math.min(180, Math.max(24, Math.floor(durationFrames / 2)));
    const blockSize = Math.max(1, Math.floor(channel.length / sampleCount));
    const peaks: number[] = [];
    for (let i = 0; i < sampleCount; i++) {
      let max = 0;
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      for (let j = start; j < end; j++) {
        const v = Math.abs(channel[j]);
        if (v > max) max = v;
      }
      peaks.push(max);
    }
    return { durationFrames, peaks, objectUrl };
  } finally {
    await audioCtx.close();
  }
}

interface TimelinePanelProps {
  onExportPanel?: (panelId: string) => void;
}

export function TimelinePanel({ onExportPanel }: TimelinePanelProps) {
  const project = useBoardStore((s) => s.project);
  const activePanelId = useBoardStore((s) => s.activePanelId);
  const playheadFrame = useBoardStore((s) => s.playheadFrame);
  const isPlaying = useBoardStore((s) => s.isPlaying);
  const playbackRate = useBoardStore((s) => s.playbackRate);
  const isLooping = useBoardStore((s) => s.isLooping);
  const snapping = useBoardStore((s) => s.snapping);
  const pixelsPerFrame = useBoardStore((s) => s.pixelsPerFrame);
  const videoTrackVisible = useBoardStore((s) => s.videoTrackVisible);
  const videoTrackLocked = useBoardStore((s) => s.videoTrackLocked);

  const lanesScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAudioTrackRef = useRef<string | null>(null);

  const [ctxMenu, setCtxMenu] = useState<TimelineContextMenuState>(null);
  const [draggingKfInfo, setDraggingKfInfo] = useState<{
    keyframeId: string;
    frame: number;
  } | null>(null);
  const [draggedPanelId, setDraggedPanelId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    panelId: string;
    side: "before" | "after";
  } | null>(null);

  const flattened = useMemo(() => flattenPanels(project), [project]);
  const totalFrames = useMemo(() => getTotalFrames(project), [project]);

  const frameToX = (frame: number) =>
    TIMELINE_PAD_LEFT + frame * pixelsPerFrame;

  const timelineWidth = Math.max(
    900,
    Math.ceil(frameToX(totalFrames + 48))
  );

  const sceneIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    project.scenes.forEach((s, idx) => map.set(s.id, idx));
    return map;
  }, [project.scenes]);

  const fps = Math.max(1, Math.round(project.fps));
  const majorStepFrames = useMemo(() => {
    const pxPerSec = fps * pixelsPerFrame;
    if (pxPerSec >= 110) return fps;
    if (pxPerSec >= 55) return fps * 2;
    return fps * 5;
  }, [fps, pixelsPerFrame]);

  const minorStepFrames = Math.max(1, Math.round(majorStepFrames / 4));

  const rulerTicks = useMemo(() => {
    const ticks: { frame: number; major: boolean; label: string }[] = [];
    const maxFrame = totalFrames + 48;
    for (let f = 0; f <= maxFrame; f += minorStepFrames) {
      const major = f % majorStepFrames === 0;
      const totalSec = Math.floor(f / fps);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      ticks.push({ frame: f, major, label: `${mm}:${ss}` });
    }
    return ticks;
  }, [totalFrames, minorStepFrames, majorStepFrames, fps]);

  const clientXToFrame = (clientX: number) => {
    const el = lanesScrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft - TIMELINE_PAD_LEFT;
    return Math.max(0, Math.round(x / pixelsPerFrame));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setCtxMenu(null);
    if (isPlaying) boardActions.setPlaying(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    boardActions.setPlayheadFrame(clientXToFrame(e.clientX), true);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    boardActions.setPlayheadFrame(clientXToFrame(e.clientX), true);
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const addKeyframeAtGlobalFrame = (globalFrame: number) => {
    const hit = findPanelAtFrame(flattened, globalFrame);
    if (!hit) return;
    const local = Math.max(
      0,
      Math.min(hit.panel.durationFrames - 1, globalFrame - hit.startFrame)
    );
    const pose = evaluatePanelCamera(hit.panel, local);
    boardActions.upsertCameraKeyframe(hit.panel.id, local, pose, "linear", true);
    boardActions.setPlayheadFrame(hit.startFrame + local, true);
  };

  const startTrimPanel = (
    e: React.PointerEvent<HTMLDivElement>,
    panelId: string,
    initialDuration: number
  ) => {
    e.stopPropagation();
    if (videoTrackLocked) return;
    const startX = e.clientX;
    let latestDuration = initialDuration;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      let next = initialDuration + Math.round(dx / pixelsPerFrame);
      if (snapping && !ev.shiftKey) {
        next = Math.round(next / 6) * 6;
      }
      latestDuration = Math.max(4, Math.min(2400, next));
      boardActions.setPanelDuration(panelId, latestDuration, false);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (latestDuration !== initialDuration) {
        boardActions.setPanelDuration(panelId, initialDuration, false);
        boardActions.setPanelDuration(panelId, latestDuration, true);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startDragKeyframe = (
    e: React.PointerEvent<HTMLButtonElement>,
    panelId: string,
    panelStartFrame: number,
    panelDuration: number,
    keyframeId: string,
    initialLocalFrame: number
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setCtxMenu(null);

    const beforeProject = boardActions.getState().project;
    let activeKfId = keyframeId;

    if (e.altKey) {
      const dupId = boardActions.duplicateCameraKeyframe(
        panelId,
        keyframeId,
        initialLocalFrame
      );
      if (dupId) activeKfId = dupId;
    }

    const startX = e.clientX;
    let moved = false;
    let latestLocal = initialLocalFrame;

    setDraggingKfInfo({ keyframeId: activeKfId, frame: initialLocalFrame });

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 2) moved = true;
      const nextLocal = initialLocalFrame + Math.round(dx / pixelsPerFrame);
      latestLocal = Math.max(0, Math.min(panelDuration - 1, nextLocal));
      setDraggingKfInfo({ keyframeId: activeKfId, frame: latestLocal });
      boardActions.moveCameraKeyframe(panelId, activeKfId, latestLocal, false);
      boardActions.setPlayheadFrame(panelStartFrame + latestLocal, true);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setDraggingKfInfo(null);
      if (!moved) {
        boardActions.setPlayheadFrame(panelStartFrame + initialLocalFrame, true);
      } else if (!e.altKey && beforeProject !== boardActions.getState().project) {
        boardActions.pushHistorySnapshot(beforeProject);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startDragAudioClip = (
    e: React.PointerEvent<HTMLDivElement>,
    trackId: string,
    clipId: string,
    initialStartFrame: number,
    locked: boolean
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (locked) return;
    const beforeProject = boardActions.getState().project;
    const startX = e.clientX;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 2) moved = true;
      let next = initialStartFrame + Math.round(dx / pixelsPerFrame);
      if (snapping && !ev.shiftKey) {
        next = Math.round(next / 6) * 6;
      }
      boardActions.moveAudioClip(trackId, clipId, Math.max(0, next));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved && beforeProject !== boardActions.getState().project) {
        boardActions.pushHistorySnapshot(beforeProject);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const triggerAudioImport = (trackId: string) => {
    pendingAudioTrackRef.current = trackId;
    fileInputRef.current?.click();
  };

  const handleAudioFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const trackId = pendingAudioTrackRef.current ?? project.audioTracks[0]?.id;
    if (!file || !trackId) return;

    try {
      const { durationFrames, peaks, objectUrl } = await decodeAudioPeaks(
        file,
        project.fps
      );
      boardActions.addAudioClip(trackId, {
        id: createId("aclip"),
        name: file.name,
        assetPath: file.name,
        objectUrl,
        peaks,
        startFrame: playheadFrame,
        durationFrames,
        sourceInFrame: 0,
        gain: 1,
      });
    } catch {
      boardActions.addAudioClip(trackId, {
        id: createId("aclip"),
        name: file.name,
        assetPath: file.name,
        peaks: Array.from(
          { length: 48 },
          (_, i) => 0.25 + ((i * 7) % 10) * 0.06
        ),
        startFrame: playheadFrame,
        durationFrames: Math.round(project.fps * 3),
        sourceInFrame: 0,
        gain: 1,
      });
    }
  };

  // ---- Right-Click Context Menus ----
  const openRulerMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clickFrame = clientXToFrame(e.clientX);
    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        {
          label: `Add Marker at f${clickFrame}`,
          shortcut: "M",
          onSelect: () => boardActions.addMarker(clickFrame, `Beat f${clickFrame}`),
        },
        {
          label: "Jump Playhead Here",
          onSelect: () => boardActions.setPlayheadFrame(clickFrame, true),
        },
        { type: "separator" },
        {
          label: "Jump to Start",
          shortcut: "Home",
          onSelect: () => boardActions.setPlayheadFrame(0, true),
        },
      ],
    });
  };

  const openCamLaneMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clickFrame = clientXToFrame(e.clientX);
    const hit = findPanelAtFrame(flattened, clickFrame);
    if (!hit) return;
    const local = Math.max(
      0,
      Math.min(hit.panel.durationFrames - 1, clickFrame - hit.startFrame)
    );
    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        { type: "label", text: `SC${hit.sceneNumber} · P${hit.panel.name} · f${local}` },
        {
          label: `Add Camera Keyframe at f${local}`,
          shortcut: "F6",
          onSelect: () => addKeyframeAtGlobalFrame(clickFrame),
        },
        {
          label: "Reset Panel Camera",
          danger: true,
          disabled: hit.panel.cameraKeyframes.length === 0,
          onSelect: () => boardActions.resetPanelCamera(hit.panel.id),
        },
      ],
    });
  };

  const openMarkerMenu = (
    e: React.MouseEvent,
    markerId: string,
    markerFrame: number,
    markerLabel: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        { type: "label", text: `${markerLabel} (f${markerFrame})` },
        {
          label: "Jump to Marker",
          onSelect: () => boardActions.setPlayheadFrame(markerFrame, true),
        },
        {
          label: "Delete Marker",
          danger: true,
          onSelect: () => boardActions.deleteMarker(markerId),
        },
      ],
    });
  };

  const openPanelClipMenu = (
    e: React.MouseEvent,
    panelId: string,
    panelStartFrame: number,
    panelDuration: number,
    panelIdx: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    boardActions.selectPanel(panelId, false);
    const localAtPlayhead = playheadFrame - panelStartFrame;
    const canSplit =
      localAtPlayhead >= 4 && panelDuration - localAtPlayhead >= 4;
    const targetEntry = flattened[panelIdx];
    const targetPanel = targetEntry?.panel;
    const ownerSceneIdx = targetEntry
      ? project.scenes.findIndex((s) => s.id === targetEntry.sceneId)
      : -1;
    const ownerScene = ownerSceneIdx >= 0 ? project.scenes[ownerSceneIdx] : null;
    const panelIndexInScene = ownerScene
      ? ownerScene.panels.findIndex((p) => p.id === panelId)
      : 0;
    const otherScenes = project.scenes.filter(
      (s) => s.id !== targetEntry?.sceneId
    );

    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        {
          label: "Split Panel at Playhead",
          shortcut: "Ctrl+B",
          disabled: !canSplit,
          onSelect: () => boardActions.splitPanelAtPlayhead(),
        },
        { type: "separator" },
        {
          label: "Insert Panel Before",
          onSelect: () => boardActions.insertPanelRelative(panelId, "before"),
        },
        {
          label: "Insert Panel After",
          onSelect: () => boardActions.insertPanelRelative(panelId, "after"),
        },
        {
          label: "Duplicate Panel",
          onSelect: () => boardActions.duplicatePanelById(panelId),
        },
        {
          label: "Export Panel (PNG/JPG)...",
          onSelect: () => onExportPanel?.(panelId),
        },
        { type: "separator" },
        { type: "label", text: "Scene Actions" },
        {
          label: "Start New Scene Here",
          disabled: panelIndexInScene <= 0,
          onSelect: () => boardActions.splitSceneAtPanel(panelId),
        },
        {
          label: "Add New Scene After",
          onSelect: () => boardActions.addSceneAfterActive(),
        },
        {
          label: "Merge Scene with Previous",
          disabled: ownerSceneIdx <= 0 || !ownerScene,
          onSelect: () =>
            ownerScene && boardActions.mergeSceneWithPrevious(ownerScene.id),
        },
        ...otherScenes.map((s) => ({
          label: `Move to SC ${s.number} (${s.heading.slice(0, 18)})`,
          onSelect: () => boardActions.movePanelToScene(panelId, s.id),
        })),
        { type: "separator" },
        { type: "label", text: "Set Duration" },
        {
          label: "12 frames (0.5s)",
          checked: panelDuration === 12,
          onSelect: () => boardActions.setPanelDuration(panelId, 12, true),
        },
        {
          label: "24 frames (1.0s)",
          checked: panelDuration === 24,
          onSelect: () => boardActions.setPanelDuration(panelId, 24, true),
        },
        {
          label: "48 frames (2.0s)",
          checked: panelDuration === 48,
          onSelect: () => boardActions.setPanelDuration(panelId, 48, true),
        },
        {
          label: "72 frames (3.0s)",
          checked: panelDuration === 72,
          onSelect: () => boardActions.setPanelDuration(panelId, 72, true),
        },
        { type: "separator" },
        {
          label: "Move Panel Left",
          disabled: panelIdx <= 0,
          onSelect: () => boardActions.movePanelStep(panelId, -1),
        },
        {
          label: "Move Panel Right",
          disabled: panelIdx >= flattened.length - 1,
          onSelect: () => boardActions.movePanelStep(panelId, 1),
        },
        { type: "separator" },
        {
          label: "Add Camera Keyframe Here",
          shortcut: "F6",
          onSelect: () => {
            if (!targetPanel) return;
            const local = Math.max(
              0,
              Math.min(panelDuration - 1, playheadFrame - panelStartFrame)
            );
            const pose = evaluatePanelCamera(targetPanel, local);
            boardActions.upsertCameraKeyframe(panelId, local, pose, "linear", true);
          },
        },
        {
          label: "Reset Panel Camera",
          onSelect: () => boardActions.resetPanelCamera(panelId),
        },
        { type: "separator" },
        {
          label: "Delete Panel",
          danger: true,
          disabled: flattened.length <= 1,
          onSelect: () => boardActions.deletePanel(panelId),
        },
      ],
    });
  };

  const openKeyframeMenu = (
    e: React.MouseEvent,
    panelId: string,
    panelStartFrame: number,
    panelDuration: number,
    keyframeId: string,
    kfFrame: number,
    kfEasing: CameraEasing
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const easings: { id: CameraEasing; label: string }[] = [
      { id: "linear", label: "Linear" },
      { id: "easeInOut", label: "Ease In-Out" },
      { id: "easeIn", label: "Ease In" },
      { id: "easeOut", label: "Ease Out" },
      { id: "hold", label: "Hold" },
    ];

    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        { type: "label", text: `Camera Keyframe · f${kfFrame}` },
        {
          label: "Jump Playhead Here",
          onSelect: () =>
            boardActions.setPlayheadFrame(panelStartFrame + kfFrame, true),
        },
        {
          label: "Duplicate Keyframe (+12f)",
          onSelect: () =>
            boardActions.duplicateCameraKeyframe(
              panelId,
              keyframeId,
              Math.min(panelDuration - 1, kfFrame + 12)
            ),
        },
        { type: "separator" },
        { type: "label", text: "Interpolation Easing" },
        ...easings.map((ez) => ({
          label: ez.label,
          checked: kfEasing === ez.id,
          onSelect: () =>
            boardActions.updateCameraKeyframeEasing(panelId, keyframeId, ez.id),
        })),
        { type: "separator" },
        {
          label: "Delete Keyframe",
          danger: true,
          onSelect: () =>
            boardActions.deleteCameraKeyframe(panelId, keyframeId),
        },
      ],
    });
  };

  const openAudioClipMenu = (
    e: React.MouseEvent,
    trackId: string,
    clipId: string,
    startFrame: number,
    durationFrames: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const offset = playheadFrame - startFrame;
    const canSplit = offset >= 4 && durationFrames - offset >= 4;
    setCtxMenu({
      x: e.clientX,
      y: e.clientY,
      entries: [
        {
          label: "Split Audio at Playhead",
          disabled: !canSplit,
          onSelect: () =>
            boardActions.splitAudioClipAtPlayhead(trackId, clipId),
        },
        {
          label: "Duplicate Audio Clip",
          onSelect: () => boardActions.duplicateAudioClip(trackId, clipId),
        },
        { type: "separator" },
        {
          label: "Delete Audio Clip",
          danger: true,
          onSelect: () => boardActions.deleteAudioClip(trackId, clipId),
        },
      ],
    });
  };

  return (
    <section className="board-timeline" aria-label="Animatic Timeline">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        style={{ display: "none" }}
        onChange={handleAudioFileSelected}
      />

      {/* Streamlined DaVinci-style Transport & Edit Bar */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-group">
          <div className="pill-split-group">
            <button
              type="button"
              className="tl-btn primary"
              title="Insert New Panel After Active"
              onClick={() => boardActions.addPanelAfterActive()}
            >
              <Plus size={13} />
              <span>Panel</span>
            </button>
            <span className="pill-split-div" aria-hidden="true" />
            <button
              type="button"
              className="tl-btn"
              title="Add New Scene After Active Scene"
              onClick={() => boardActions.addSceneAfterActive()}
            >
              <Plus size={13} />
              <span>Scene</span>
            </button>
          </div>
          <button
            type="button"
            className="tl-btn is-icon-only"
            title="Split Panel at Playhead (Ctrl+B)"
            onClick={() => boardActions.splitPanelAtPlayhead()}
          >
            <Scissors size={13} />
          </button>
          <button
            type="button"
            className={`tl-btn is-icon-only ${snapping ? "is-active" : ""}`}
            title="Clip Snapping (Hold Shift to bypass)"
            onClick={() => boardActions.toggleSnapping()}
          >
            <Magnet size={13} />
          </button>
          <button
            type="button"
            className="tl-btn"
            title="Import Audio Clip at Playhead"
            onClick={() =>
              project.audioTracks[0] &&
              triggerAudioImport(project.audioTracks[0].id)
            }
          >
            <Music size={13} />
            <span>Audio</span>
          </button>
        </div>

        {/* Center Transport & Timecode */}
        <div className="tl-transport">
          <span className="tl-timecode" title="SMPTE Timecode (HH:MM:SS:FF)">
            {formatTimecode(playheadFrame, project.fps)}
          </span>
          <div className="tl-transport-btns">
            <button
              type="button"
              className="tl-icon-btn"
              title="Previous Panel (,)"
              onClick={() => boardActions.stepPanel(-1)}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className={`tl-play-btn ${isPlaying ? "is-playing" : ""}`}
              title="Play / Pause (Space or J/K/L)"
              onClick={() => boardActions.togglePlaying()}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              className="tl-icon-btn"
              title="Next Panel (.)"
              onClick={() => boardActions.stepPanel(1)}
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              className={`tl-icon-btn ${isLooping ? "is-active" : ""}`}
              title="Loop Playback"
              onClick={() => boardActions.toggleLooping()}
            >
              <Repeat size={13} />
            </button>
          </div>
          {isPlaying && playbackRate !== 1 && (
            <span className="tl-rate-badge">{playbackRate}×</span>
          )}
          <span className="tl-frame-count">
            {playheadFrame + 1}/{totalFrames}f
          </span>
        </div>

        {/* Right Zoom Slider + Collapse Timeline */}
        <div className="tl-toolbar-group">
          <input
            type="range"
            className="tl-zoom-slider"
            title="Timeline Zoom"
            min={1.2}
            max={16}
            step={0.2}
            value={pixelsPerFrame}
            onChange={(e) =>
              boardActions.setPixelsPerFrame(Number(e.target.value))
            }
          />
          <button
            type="button"
            className="tl-btn is-icon-only"
            title="Hide Timeline (Shift+T)"
            onClick={() => boardActions.togglePanelVisibility("showTimeline")}
          >
            <PanelBottomClose size={13} />
          </button>
        </div>
      </div>

      {/* Multi-Track Body */}
      <div className="tl-body">
        <div className="tl-headers">
          <div className="tl-header-ruler">{project.fps} FPS</div>

          <div className="tl-track-header is-video">
            <span className="track-badge video">V1</span>
            <span className="track-name">Storyboard</span>
            <div className="track-flags">
              <button
                type="button"
                className={`flag-btn ${!videoTrackVisible ? "is-off" : ""}`}
                title="Toggle Track Visibility"
                onClick={() => boardActions.toggleVideoTrackVisible()}
              >
                {videoTrackVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              <button
                type="button"
                className={`flag-btn ${videoTrackLocked ? "is-warn" : ""}`}
                title="Lock Track"
                onClick={() => boardActions.toggleVideoTrackLocked()}
              >
                {videoTrackLocked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
            </div>
          </div>

          {/* Dedicated Camera Keyframes Sub-Track Header */}
          <div className="tl-track-header is-camera">
            <span className="track-badge camera">CAM</span>
            <span className="track-name">Camera Keys</span>
            <div className="track-flags">
              <button
                type="button"
                className="flag-btn"
                title="Add Camera Keyframe at Playhead (F6)"
                onClick={() => addKeyframeAtGlobalFrame(playheadFrame)}
              >
                <Diamond size={10} />
              </button>
            </div>
          </div>

          {project.audioTracks.map((track, idx) => (
            <div key={track.id} className="tl-track-header is-audio">
              <span className="track-badge audio">A{idx + 1}</span>
              <span className="track-name" title={track.name}>
                {track.name}
              </span>
              <div className="track-flags">
                <button
                  type="button"
                  className={`flag-btn text ${track.solo ? "is-solo" : ""}`}
                  title="Solo"
                  onClick={() =>
                    boardActions.toggleAudioTrackFlag(track.id, "solo")
                  }
                >
                  S
                </button>
                <button
                  type="button"
                  className={`flag-btn text ${track.muted ? "is-mute" : ""}`}
                  title="Mute"
                  onClick={() =>
                    boardActions.toggleAudioTrackFlag(track.id, "muted")
                  }
                >
                  M
                </button>
                <button
                  type="button"
                  className={`flag-btn ${track.locked ? "is-warn" : ""}`}
                  title="Lock Track"
                  onClick={() =>
                    boardActions.toggleAudioTrackFlag(track.id, "locked")
                  }
                >
                  {track.locked ? <Lock size={11} /> : <Unlock size={11} />}
                </button>
                <button
                  type="button"
                  className="flag-btn"
                  title={`Import Audio to A${idx + 1}`}
                  onClick={() => triggerAudioImport(track.id)}
                >
                  <Plus size={11} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Scrollable Timeline Lanes */}
        <div ref={lanesScrollRef} className="tl-lanes-scroll">
          <div className="tl-lanes-inner" style={{ width: timelineWidth }}>
            {/* Scrubbable Time Ruler */}
            <div
              className="tl-ruler"
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onContextMenu={openRulerMenu}
            >
              {rulerTicks.map((t) => (
                <div
                  key={t.frame}
                  className={`tl-tick ${t.major ? "is-major" : ""}`}
                  style={{ left: frameToX(t.frame) }}
                >
                  {t.major && <span className="tl-tick-label">{t.label}</span>}
                </div>
              ))}

              {/* Interactive Timeline Markers (Exact frame center) */}
              {project.markers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="tl-marker"
                  style={{
                    left: frameToX(m.frame),
                    backgroundColor: m.color,
                  }}
                  title={`${m.label} (${formatTimecode(m.frame, project.fps)}) · Right-click to delete`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    boardActions.setPlayheadFrame(m.frame, true);
                  }}
                  onContextMenu={(e) =>
                    openMarkerMenu(e, m.id, m.frame, m.label)
                  }
                />
              ))}
            </div>

            {/* V1 Storyboard Panel Clips Lane */}
            <div className="tl-lane is-video">
              {flattened.map((item) => {
                const left = frameToX(item.startFrame);
                const width = Math.max(
                  24,
                  item.panel.durationFrames * pixelsPerFrame - 1
                );
                const isSelected = item.panel.id === activePanelId;
                const sceneIdx = sceneIndexMap.get(item.sceneId) ?? 0;
                const accentColor =
                  SCENE_COLORS[sceneIdx % SCENE_COLORS.length];
                const isDropBefore =
                  dropTarget?.panelId === item.panel.id &&
                  dropTarget.side === "before";
                const isDropAfter =
                  dropTarget?.panelId === item.panel.id &&
                  dropTarget.side === "after";

                return (
                  <div
                    key={item.panel.id}
                    draggable={!videoTrackLocked && !draggingKfInfo}
                    className={`tl-panel-clip ${isSelected ? "is-selected" : ""} ${
                      isDropBefore ? "drop-before" : ""
                    } ${isDropAfter ? "drop-after" : ""}`}
                    style={{ left, width }}
                    onClick={() => boardActions.selectPanel(item.panel.id, true)}
                    onContextMenu={(e) =>
                      openPanelClipMenu(
                        e,
                        item.panel.id,
                        item.startFrame,
                        item.panel.durationFrames,
                        item.index
                      )
                    }
                    onDragStart={(e) => {
                      setDraggedPanelId(item.panel.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", item.panel.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggedPanelId || draggedPanelId === item.panel.id) {
                        return;
                      }
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const side =
                        e.clientX - rect.left < rect.width * 0.5
                          ? "before"
                          : "after";
                      setDropTarget({ panelId: item.panel.id, side });
                    }}
                    onDragLeave={() => {
                      if (dropTarget?.panelId === item.panel.id) {
                        setDropTarget(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (
                        draggedPanelId &&
                        draggedPanelId !== item.panel.id &&
                        dropTarget
                      ) {
                        boardActions.reorderPanel(
                          draggedPanelId,
                          item.panel.id,
                          dropTarget.side
                        );
                      }
                      setDraggedPanelId(null);
                      setDropTarget(null);
                    }}
                    onDragEnd={() => {
                      setDraggedPanelId(null);
                      setDropTarget(null);
                    }}
                  >
                    <div
                      className="clip-scene-stripe"
                      style={{ backgroundColor: accentColor }}
                    />
                    <div className="clip-body">
                      {width >= 76 && (
                        <PanelClipThumbnail
                          panel={item.panel}
                          projectWidth={project.resolution.width}
                          projectHeight={project.resolution.height}
                        />
                      )}
                      <div className="clip-meta">
                        <span className="clip-title">
                          SC{item.sceneNumber} · P{item.panel.name}
                        </span>
                        <span className="clip-dur">
                          {item.panel.durationFrames}f (
                          {(item.panel.durationFrames / project.fps).toFixed(1)}s)
                        </span>
                      </div>
                    </div>

                    {/* Right-edge trim handle */}
                    <div
                      className="clip-trim-handle"
                      title="Drag to trim panel duration"
                      onPointerDown={(e) =>
                        startTrimPanel(
                          e,
                          item.panel.id,
                          item.panel.durationFrames
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>

            {/* Dedicated Pixel-Exact Camera Keyframe Lane */}
            <div
              className="tl-lane is-camera"
              title="Double-click to add a camera keyframe · Drag diamonds to retime · Alt+Drag to duplicate"
              onDoubleClick={(e) => {
                const frame = clientXToFrame(e.clientX);
                addKeyframeAtGlobalFrame(frame);
              }}
              onContextMenu={openCamLaneMenu}
            >
              {/* Panel boundary guides & interpolation rails */}
              {flattened.map((item) => {
                const sorted = [...item.panel.cameraKeyframes].sort(
                  (a, b) => a.frame - b.frame
                );
                const firstKf = sorted[0];
                const lastKf = sorted[sorted.length - 1];
                return (
                  <div key={`cam-span-${item.panel.id}`}>
                    {/* Faint panel cut tick */}
                    <div
                      className="cam-panel-divider"
                      style={{ left: frameToX(item.startFrame) }}
                    />
                    {/* Connecting interpolation bar between first & last keyframe */}
                    {firstKf && lastKf && lastKf.frame > firstKf.frame && (
                      <div
                        className="cam-interp-bar"
                        style={{
                          left: frameToX(item.startFrame + firstKf.frame),
                          width: (lastKf.frame - firstKf.frame) * pixelsPerFrame,
                        }}
                      />
                    )}
                    {/* Exact frame-centered keyframe diamonds */}
                    {sorted.map((kf) => {
                      const globalFrame = item.startFrame + kf.frame;
                      const isAtPlayhead = playheadFrame === globalFrame;
                      const isDraggingThis =
                        draggingKfInfo?.keyframeId === kf.id;
                      return (
                        <button
                          key={kf.id}
                          type="button"
                          className={`cam-kf-diamond ${
                            isAtPlayhead || isDraggingThis ? "is-active" : ""
                          }`}
                          style={{ left: frameToX(globalFrame) }}
                          title={`SC${item.sceneNumber} P${item.panel.name} · f${kf.frame} (Timeline f${globalFrame}) · ${Math.round(kf.zoom * 100)}% (${kf.easing}) · Drag to move · Alt+Drag to duplicate`}
                          onPointerDown={(e) =>
                            startDragKeyframe(
                              e,
                              item.panel.id,
                              item.startFrame,
                              item.panel.durationFrames,
                              kf.id,
                              kf.frame
                            )
                          }
                          onContextMenu={(e) =>
                            openKeyframeMenu(
                              e,
                              item.panel.id,
                              item.startFrame,
                              item.panel.durationFrames,
                              kf.id,
                              kf.frame,
                              kf.easing
                            )
                          }
                        >
                          {isDraggingThis && (
                            <span className="kf-drag-tip">
                              f{draggingKfInfo.frame}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Audio Track Lanes */}
            {project.audioTracks.map((track) => (
              <div
                key={track.id}
                className={`tl-lane is-audio ${track.muted ? "is-muted" : ""}`}
              >
                {track.clips.map((clip) => {
                  const left = frameToX(clip.startFrame);
                  const width = Math.max(
                    24,
                    clip.durationFrames * pixelsPerFrame
                  );
                  return (
                    <div
                      key={clip.id}
                      className="tl-audio-clip"
                      style={{ left, width }}
                      title={`${clip.name} · Drag to move · Right-click options`}
                      onPointerDown={(e) =>
                        startDragAudioClip(
                          e,
                          track.id,
                          clip.id,
                          clip.startFrame,
                          track.locked
                        )
                      }
                      onContextMenu={(e) =>
                        openAudioClipMenu(
                          e,
                          track.id,
                          clip.id,
                          clip.startFrame,
                          clip.durationFrames
                        )
                      }
                    >
                      <span className="audio-clip-name">{clip.name}</span>
                      <div className="audio-waveform">
                        {clip.peaks.map((pk, idx) => (
                          <span
                            key={idx}
                            className="wave-bar"
                            style={{ height: `${Math.max(12, pk * 100)}%` }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {/* DaVinci Playhead (Exact center aligned to frameToX(playheadFrame)) */}
            <div
              className="tl-playhead"
              style={{
                transform: `translateX(${frameToX(playheadFrame)}px)`,
              }}
            >
              <div className="tl-playhead-head" />
              <div className="tl-playhead-line" />
            </div>
          </div>
        </div>
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          entries={ctxMenu.entries}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </section>
  );
}
