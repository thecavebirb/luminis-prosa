import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  Volume2,
  X,
} from "lucide-react";
import { evaluatePanelCamera } from "../canvas";
import { ContextMenu, type ContextMenuEntry } from "../components/ContextMenu";
import {
  cacheDecodedAudioBuffer,
  getClipPlaybackRate,
  resumeAudioContext,
} from "../playback";
import {
  boardActions,
  createId,
  findPanelAtFrame,
  flattenPanels,
  formatTimecode,
  getTotalFrames,
  parseTimecode,
  useBoardStore,
} from "../store/useBoardStore";
import type { AudioClip, BoardProject, CameraEasing } from "../types/board";
import { PanelClipThumbnail } from "./PanelClipThumbnail";

const SCENE_COLORS = ["#3b82f6", "#14b8a6", "#a855f7", "#f59e0b", "#ec4899"];
const AUDIO_SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const AUDIO_VOLUME_PRESETS = [0, 50, 100, 150, 200];

/**
 * Shared horizontal lead-in (px) so Frame 0's playhead head & keyframe diamonds
 * align pixel-perfectly with the ruler without being clipped at x = 0.
 */
const TIMELINE_PAD_LEFT = 14;
const SNAP_THRESHOLD_PX = 8;

type ClipTrimPreview =
  | {
      kind: "panel-end";
      panelId: string;
      initialDuration: number;
      visualDuration: number;
      commitDuration: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "panel-roll";
      prevPanelId: string;
      panelId: string;
      prevInitialDuration: number;
      initialDuration: number;
      visualDelta: number;
      commitDelta: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "panel-start-first";
      panelId: string;
      initialDuration: number;
      visualTrim: number;
      commitTrim: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "audio-move";
      trackId: string;
      clipId: string;
      initialStart: number;
      visualStart: number;
      commitStart: number;
      durationFrames: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "audio-end";
      trackId: string;
      clipId: string;
      startFrame: number;
      sourceInFrame: number;
      initialDuration: number;
      visualDuration: number;
      commitDuration: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "audio-start";
      trackId: string;
      clipId: string;
      initialStart: number;
      initialDuration: number;
      initialSourceIn: number;
      playbackRate: number;
      visualDelta: number;
      commitDelta: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "audio-retime-end";
      trackId: string;
      clipId: string;
      startFrame: number;
      sourceInFrame: number;
      initialDuration: number;
      initialRate: number;
      visualDuration: number;
      commitDuration: number;
      visualRate: number;
      commitRate: number;
      edgeFrame: number;
      snapFrame: number | null;
    }
  | {
      kind: "audio-retime-start";
      trackId: string;
      clipId: string;
      initialStart: number;
      initialDuration: number;
      initialSourceIn: number;
      initialRate: number;
      visualStart: number;
      commitStart: number;
      visualDuration: number;
      commitDuration: number;
      visualRate: number;
      commitRate: number;
      edgeFrame: number;
      snapFrame: number | null;
    };

function snapFrameValue(
  rawFrame: number,
  targets: number[],
  pxPerFrame: number,
  enabled: boolean,
  minFrame: number,
  maxFrame: number,
  ignoredTarget?: number | null
): { visualFrame: number; commitFrame: number; snapFrame: number | null } {
  const clampedRaw = Math.max(minFrame, Math.min(maxFrame, rawFrame));
  if (enabled && targets.length > 0) {
    const thresholdFrames = SNAP_THRESHOLD_PX / Math.max(0.5, pxPerFrame);
    let bestTarget: number | null = null;
    let bestDist = thresholdFrames;
    for (const t of targets) {
      if (t < minFrame || t > maxFrame) continue;
      if (
        ignoredTarget !== null &&
        ignoredTarget !== undefined &&
        Math.abs(t - ignoredTarget) < 0.001
      ) {
        continue;
      }
      const dist = Math.abs(clampedRaw - t);
      if (dist <= bestDist) {
        bestDist = dist;
        bestTarget = t;
      }
    }
    if (bestTarget !== null) {
      return {
        visualFrame: bestTarget,
        commitFrame: bestTarget,
        snapFrame: bestTarget,
      };
    }
  }
  return {
    visualFrame: clampedRaw,
    commitFrame: Math.max(minFrame, Math.min(maxFrame, Math.round(clampedRaw))),
    snapFrame: null,
  };
}

function formatSignedFrames(delta: number): string {
  return delta >= 0 ? `+${delta}f` : `${delta}f`;
}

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
    cacheDecodedAudioBuffer(objectUrl, decoded);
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
  const selectedAudioClip = useBoardStore((s) => s.selectedAudioClip);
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
  const timecodeInputRef = useRef<HTMLInputElement | null>(null);
  const volumePopoverRef = useRef<HTMLDivElement | null>(null);
  const pendingAudioTrackRef = useRef<string | null>(null);
  const suppressClipClickRef = useRef(false);
  const cancelActiveDragRef = useRef<(() => void) | null>(null);

  const [ctxMenu, setCtxMenu] = useState<TimelineContextMenuState>(null);
  const [trimPreview, setTrimPreview] = useState<ClipTrimPreview | null>(null);
  const [retimeClipIds, setRetimeClipIds] = useState<string[]>([]);
  const [volumePopover, setVolumePopover] = useState<{
    trackId: string;
    clipId: string;
    x: number;
    y: number;
    initialGain: number;
    beforeProject: BoardProject;
  } | null>(null);
  const [volumePopoverPos, setVolumePopoverPos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [isEditingTimecode, setIsEditingTimecode] = useState(false);
  const [timecodeDraft, setTimecodeDraft] = useState("");
  const [timecodeInvalid, setTimecodeInvalid] = useState(false);
  const [draggingKfInfo, setDraggingKfInfo] = useState<{
    keyframeId: string;
    frame: number;
  } | null>(null);
  const [draggedPanelId, setDraggedPanelId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    panelId: string;
    side: "before" | "after";
  } | null>(null);

  useEffect(() => {
    return () => {
      cancelActiveDragRef.current?.();
    };
  }, []);

  const toggleClipRetimeMode = (clipId: string) => {
    setRetimeClipIds((prev) =>
      prev.includes(clipId)
        ? prev.filter((id) => id !== clipId)
        : [...prev, clipId]
    );
  };

  const closeVolumePopover = () => {
    setVolumePopover((curr) => {
      if (!curr) return null;
      const curState = boardActions.getState();
      const track = curState.project.audioTracks.find(
        (t) => t.id === curr.trackId
      );
      const clip = track?.clips.find((c) => c.id === curr.clipId);
      if (clip && Math.abs(clip.gain - curr.initialGain) >= 0.005) {
        boardActions.pushHistorySnapshot(curr.beforeProject);
      }
      return null;
    });
    setVolumePopoverPos(null);
  };

  useLayoutEffect(() => {
    if (!volumePopover) {
      setVolumePopoverPos(null);
      return;
    }
    const clamp = () => {
      const el = volumePopoverRef.current;
      const w = el ? el.getBoundingClientRect().width : 244;
      const h = el ? el.getBoundingClientRect().height : 148;
      const pad = 10;
      setVolumePopoverPos({
        left: Math.max(pad, Math.min(volumePopover.x, window.innerWidth - w - pad)),
        top: Math.max(pad, Math.min(volumePopover.y, window.innerHeight - h - pad)),
      });
    };
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [volumePopover]);

  useEffect(() => {
    if (!volumePopover) return;
    const onDown = (e: MouseEvent) => {
      if (
        volumePopoverRef.current &&
        !volumePopoverRef.current.contains(e.target as Node)
      ) {
        closeVolumePopover();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        closeVolumePopover();
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [volumePopover]);

  const flattened = useMemo(() => flattenPanels(project), [project]);
  const totalFrames = useMemo(() => getTotalFrames(project), [project]);

  const previewPanels = useMemo(() => {
    let cursor = 0;
    return flattened.map((item) => {
      let visualStart = cursor;
      let visualDuration = item.panel.durationFrames;
      let displayDuration = item.panel.durationFrames;
      let keyframeShift = 0;

      if (trimPreview?.kind === "panel-end") {
        if (item.panel.id === trimPreview.panelId) {
          visualDuration = trimPreview.visualDuration;
          displayDuration = trimPreview.commitDuration;
        }
      } else if (trimPreview?.kind === "panel-roll") {
        if (item.panel.id === trimPreview.prevPanelId) {
          visualDuration =
            trimPreview.prevInitialDuration + trimPreview.visualDelta;
          displayDuration =
            trimPreview.prevInitialDuration + trimPreview.commitDelta;
        } else if (item.panel.id === trimPreview.panelId) {
          visualDuration = trimPreview.initialDuration - trimPreview.visualDelta;
          displayDuration =
            trimPreview.initialDuration - trimPreview.commitDelta;
          keyframeShift = -trimPreview.visualDelta;
        }
      } else if (
        trimPreview?.kind === "panel-start-first" &&
        item.panel.id === trimPreview.panelId
      ) {
        visualStart = trimPreview.visualTrim;
        visualDuration = trimPreview.initialDuration - trimPreview.visualTrim;
        displayDuration = trimPreview.initialDuration - trimPreview.commitTrim;
        keyframeShift = -trimPreview.visualTrim;
      }

      cursor = visualStart + visualDuration;
      return {
        ...item,
        visualStart,
        visualDuration,
        displayDuration,
        keyframeShift,
      };
    });
  }, [flattened, trimPreview]);

  const previewTotalFrames = useMemo(() => {
    const last = previewPanels[previewPanels.length - 1];
    let maxFrame = last
      ? Math.ceil(last.visualStart + last.visualDuration)
      : totalFrames;
    if (trimPreview?.kind === "audio-move") {
      maxFrame = Math.max(
        maxFrame,
        Math.ceil(trimPreview.visualStart + trimPreview.durationFrames)
      );
    } else if (
      trimPreview?.kind === "audio-end" ||
      trimPreview?.kind === "audio-retime-end"
    ) {
      maxFrame = Math.max(
        maxFrame,
        Math.ceil(trimPreview.startFrame + trimPreview.visualDuration)
      );
    }
    return Math.max(1, maxFrame);
  }, [previewPanels, totalFrames, trimPreview]);

  const selectedAudioMeta = useMemo(() => {
    if (!selectedAudioClip) return null;
    const trackIdx = project.audioTracks.findIndex(
      (t) => t.id === selectedAudioClip.trackId
    );
    if (trackIdx === -1) return null;
    const track = project.audioTracks[trackIdx];
    const clip = track.clips.find((c) => c.id === selectedAudioClip.clipId);
    if (!clip) return null;
    return { track, trackIdx, clip };
  }, [project.audioTracks, selectedAudioClip]);

  const scrollPlayheadIntoView = (frame: number) => {
    const el = lanesScrollRef.current;
    if (!el) return;
    const targetX = TIMELINE_PAD_LEFT + frame * pixelsPerFrame;
    const viewLeft = el.scrollLeft;
    const viewRight = viewLeft + el.clientWidth;
    const pad = 48;
    if (targetX < viewLeft + pad || targetX > viewRight - pad) {
      el.scrollTo({
        left: Math.max(0, targetX - el.clientWidth * 0.4),
        behavior: "smooth",
      });
    }
  };

  const commitTimecodeEdit = (blurAfter: boolean) => {
    const parsed = parseTimecode(timecodeDraft, project.fps);
    if (parsed === null) {
      setTimecodeInvalid(true);
      boardActions.notify(
        "Invalid timecode — use HH:MM:SS:FF, MM:SS, 2.5s, or frame #"
      );
      window.setTimeout(() => setTimecodeInvalid(false), 1200);
      if (blurAfter) {
        setIsEditingTimecode(false);
        timecodeInputRef.current?.blur();
      }
      return;
    }
    const maxFrame = Math.max(0, totalFrames - 1);
    const clamped = Math.max(0, Math.min(maxFrame, parsed));
    resumeAudioContext();
    boardActions.setPlayheadFrame(clamped, true);
    scrollPlayheadIntoView(clamped);
    setTimecodeInvalid(false);
    setIsEditingTimecode(false);
    if (blurAfter) {
      timecodeInputRef.current?.blur();
    }
  };

  const frameToX = (frame: number) =>
    TIMELINE_PAD_LEFT + frame * pixelsPerFrame;

  const timelineWidth = Math.max(
    900,
    Math.ceil(frameToX(previewTotalFrames + 48))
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
    const maxFrame = previewTotalFrames + 48;
    for (let f = 0; f <= maxFrame; f += minorStepFrames) {
      const major = f % majorStepFrames === 0;
      const totalSec = Math.floor(f / fps);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      ticks.push({ frame: f, major, label: `${mm}:${ss}` });
    }
    return ticks;
  }, [previewTotalFrames, minorStepFrames, majorStepFrames, fps]);

  const clientXToFrame = (clientX: number) => {
    const el = lanesScrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft - TIMELINE_PAD_LEFT;
    return Math.max(0, Math.round(x / pixelsPerFrame));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    resumeAudioContext();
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

  const collectSnapTargets = (options: {
    includePanelCuts: boolean;
    excludeAudioClipId?: string;
  }): number[] => {
    const set = new Set<number>([0, playheadFrame]);
    for (const m of project.markers) {
      set.add(m.frame);
    }
    if (options.includePanelCuts) {
      for (const item of flattened) {
        set.add(item.startFrame);
        set.add(item.endFrame);
      }
    }
    for (const track of project.audioTracks) {
      for (const clip of track.clips) {
        if (clip.id === options.excludeAudioClipId) continue;
        set.add(clip.startFrame);
        set.add(clip.startFrame + clip.durationFrames);
      }
    }
    return Array.from(set);
  };

  /**
   * Shared 60/120fps drag driver for clip start/end trimming and audio clip sliding:
   * coalesces pointer moves to requestAnimationFrame, compensates horizontal scroll,
   * auto-scrolls smoothly near viewport edges, locks cursor on document.body,
   * supports Shift (bypass snap) and Escape (cancel), and commits once on release.
   */
  const beginClipDrag = (
    e: React.PointerEvent<HTMLElement>,
    bodyClass: "is-trimming-ew" | "is-dragging-clip",
    initialPreview: ClipTrimPreview,
    compute: (deltaPx: number, shiftKey: boolean) => ClipTrimPreview,
    commit: (finalPreview: ClipTrimPreview) => void
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setCtxMenu(null);
    cancelActiveDragRef.current?.();

    const scrollEl = lanesScrollRef.current;
    const startClientX = e.clientX;
    const startScrollLeft = scrollEl?.scrollLeft ?? 0;

    let lastClientX = startClientX;
    let lastShiftKey = e.shiftKey;
    let latest = initialPreview;
    let rafId: number | null = null;
    let finished = false;
    let moved = false;

    document.body.classList.add(bodyClass);
    setTrimPreview(initialPreview);

    const applyFrame = () => {
      if (finished) return;
      let keepScrolling = false;
      if (scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        const edgeZone = 36;
        const maxScroll = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
        if (lastClientX > rect.right - edgeZone && scrollEl.scrollLeft < maxScroll) {
          const ratio = Math.min(1, (lastClientX - (rect.right - edgeZone)) / edgeZone);
          scrollEl.scrollLeft = Math.min(
            maxScroll,
            scrollEl.scrollLeft + Math.max(2, Math.round(ratio * 14))
          );
          keepScrolling = true;
        } else if (lastClientX < rect.left + edgeZone && scrollEl.scrollLeft > 0) {
          const ratio = Math.min(1, (rect.left + edgeZone - lastClientX) / edgeZone);
          scrollEl.scrollLeft = Math.max(
            0,
            scrollEl.scrollLeft - Math.max(2, Math.round(ratio * 14))
          );
          keepScrolling = true;
        }
      }

      const scrollDelta = (scrollEl?.scrollLeft ?? 0) - startScrollLeft;
      const totalDx = lastClientX - startClientX + scrollDelta;
      if (Math.abs(totalDx) > 1) moved = true;
      latest = compute(totalDx, lastShiftKey);
      setTrimPreview(latest);

      if (keepScrolling && !finished) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          applyFrame();
        });
      }
    };

    const scheduleFrame = () => {
      if (rafId !== null || finished) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyFrame();
      });
    };

    const cleanup = (cancelled: boolean, finalEvent?: PointerEvent) => {
      if (finished) return;
      finished = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.body.classList.remove(bodyClass);
      cancelActiveDragRef.current = null;

      if (!cancelled && finalEvent) {
        lastClientX = finalEvent.clientX;
        lastShiftKey = finalEvent.shiftKey;
        const scrollDelta = (scrollEl?.scrollLeft ?? 0) - startScrollLeft;
        const totalDx = lastClientX - startClientX + scrollDelta;
        if (Math.abs(totalDx) > 1) moved = true;
        latest = compute(totalDx, lastShiftKey);
      }

      if (moved) {
        suppressClipClickRef.current = true;
        window.setTimeout(() => {
          suppressClipClickRef.current = false;
        }, 0);
      }

      setTrimPreview(null);
      if (!cancelled) {
        commit(latest);
      }
    };

    const onMove = (ev: PointerEvent) => {
      lastClientX = ev.clientX;
      lastShiftKey = ev.shiftKey;
      scheduleFrame();
    };

    const onUp = (ev: PointerEvent) => cleanup(false, ev);
    const onCancel = () => cleanup(true);
    const onBlur = () => cleanup(false);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanup(true);
      } else if (ev.key === "Shift") {
        lastShiftKey = true;
        scheduleFrame();
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === "Shift") {
        lastShiftKey = false;
        scheduleFrame();
      }
    };

    cancelActiveDragRef.current = () => cleanup(true);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
  };

  const startTrimPanelEnd = (
    e: React.PointerEvent<HTMLDivElement>,
    panelId: string,
    panelStartFrame: number,
    initialDuration: number
  ) => {
    if (videoTrackLocked) return;
    const snapTargets = collectSnapTargets({ includePanelCuts: false });
    const initialEdge = panelStartFrame + initialDuration;
    let escapedInitial = false;
    const initial: ClipTrimPreview = {
      kind: "panel-end",
      panelId,
      initialDuration,
      visualDuration: initialDuration,
      commitDuration: initialDuration,
      edgeFrame: initialEdge,
      snapFrame: null,
    };

    beginClipDrag(
      e,
      "is-trimming-ew",
      initial,
      (dx, shiftKey) => {
        if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
          escapedInitial = true;
        }
        const rawEnd = initialEdge + dx / pixelsPerFrame;
        const snapped = snapFrameValue(
          rawEnd,
          snapTargets,
          pixelsPerFrame,
          snapping && !shiftKey,
          panelStartFrame + 4,
          panelStartFrame + 2400,
          escapedInitial ? null : initialEdge
        );
        return {
          kind: "panel-end",
          panelId,
          initialDuration,
          visualDuration: snapped.visualFrame - panelStartFrame,
          commitDuration: snapped.commitFrame - panelStartFrame,
          edgeFrame: snapped.visualFrame,
          snapFrame: snapped.snapFrame,
        };
      },
      (finalPreview) => {
        if (
          finalPreview.kind === "panel-end" &&
          finalPreview.commitDuration !== initialDuration
        ) {
          boardActions.setPanelDuration(
            panelId,
            finalPreview.commitDuration,
            true
          );
        }
      }
    );
  };

  const startTrimPanelStart = (
    e: React.PointerEvent<HTMLDivElement>,
    panelIndex: number
  ) => {
    if (videoTrackLocked) return;
    const item = flattened[panelIndex];
    if (!item) return;

    const snapTargets = collectSnapTargets({ includePanelCuts: false });

    if (panelIndex > 0) {
      const prev = flattened[panelIndex - 1];
      const prevInitialDuration = prev.panel.durationFrames;
      const initialDuration = item.panel.durationFrames;
      const cutFrame = item.startFrame;
      const minDelta = Math.max(
        4 - prevInitialDuration,
        initialDuration - 2400
      );
      const maxDelta = Math.min(
        2400 - prevInitialDuration,
        initialDuration - 4
      );
      let escapedInitial = false;
      const initial: ClipTrimPreview = {
        kind: "panel-roll",
        prevPanelId: prev.panel.id,
        panelId: item.panel.id,
        prevInitialDuration,
        initialDuration,
        visualDelta: 0,
        commitDelta: 0,
        edgeFrame: cutFrame,
        snapFrame: null,
      };

      beginClipDrag(
        e,
        "is-trimming-ew",
        initial,
        (dx, shiftKey) => {
          if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
            escapedInitial = true;
          }
          const rawCut = cutFrame + dx / pixelsPerFrame;
          const snapped = snapFrameValue(
            rawCut,
            snapTargets,
            pixelsPerFrame,
            snapping && !shiftKey,
            cutFrame + minDelta,
            cutFrame + maxDelta,
            escapedInitial ? null : cutFrame
          );
          return {
            kind: "panel-roll",
            prevPanelId: prev.panel.id,
            panelId: item.panel.id,
            prevInitialDuration,
            initialDuration,
            visualDelta: snapped.visualFrame - cutFrame,
            commitDelta: snapped.commitFrame - cutFrame,
            edgeFrame: snapped.visualFrame,
            snapFrame: snapped.snapFrame,
          };
        },
        (finalPreview) => {
          if (
            finalPreview.kind === "panel-roll" &&
            finalPreview.commitDelta !== 0
          ) {
            boardActions.rollPanelCut(
              prev.panel.id,
              item.panel.id,
              finalPreview.commitDelta,
              true
            );
          }
        }
      );
      return;
    }

    // Panel 0 start edge: trims frames off the beginning (clamped to [0 .. duration - 4])
    const initialDuration = item.panel.durationFrames;
    let escapedInitial = false;
    const initial: ClipTrimPreview = {
      kind: "panel-start-first",
      panelId: item.panel.id,
      initialDuration,
      visualTrim: 0,
      commitTrim: 0,
      edgeFrame: 0,
      snapFrame: null,
    };

    beginClipDrag(
      e,
      "is-trimming-ew",
      initial,
      (dx, shiftKey) => {
        if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
          escapedInitial = true;
        }
        const rawTrim = dx / pixelsPerFrame;
        const snapped = snapFrameValue(
          rawTrim,
          snapTargets,
          pixelsPerFrame,
          snapping && !shiftKey,
          0,
          Math.max(0, initialDuration - 4),
          escapedInitial ? null : 0
        );
        return {
          kind: "panel-start-first",
          panelId: item.panel.id,
          initialDuration,
          visualTrim: snapped.visualFrame,
          commitTrim: snapped.commitFrame,
          edgeFrame: snapped.visualFrame,
          snapFrame: snapped.snapFrame,
        };
      },
      (finalPreview) => {
        if (
          finalPreview.kind === "panel-start-first" &&
          finalPreview.commitTrim !== 0
        ) {
          boardActions.trimPanelStart(
            item.panel.id,
            finalPreview.commitTrim,
            true
          );
        }
      }
    );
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
    clip: AudioClip,
    locked: boolean
  ) => {
    if (locked) return;
    const snapTargets = collectSnapTargets({
      includePanelCuts: true,
      excludeAudioClipId: clip.id,
    });
    const initialStart = clip.startFrame;
    const durationFrames = clip.durationFrames;
    let escapedInitial = false;
    const initial: ClipTrimPreview = {
      kind: "audio-move",
      trackId,
      clipId: clip.id,
      initialStart,
      visualStart: initialStart,
      commitStart: initialStart,
      durationFrames,
      edgeFrame: initialStart,
      snapFrame: null,
    };

    beginClipDrag(
      e,
      "is-dragging-clip",
      initial,
      (dx, shiftKey) => {
        if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
          escapedInitial = true;
        }
        const rawStart = Math.max(0, initialStart + dx / pixelsPerFrame);
        const snapEnabled = snapping && !shiftKey;
        const startSnap = snapFrameValue(
          rawStart,
          snapTargets,
          pixelsPerFrame,
          snapEnabled,
          0,
          Number.MAX_SAFE_INTEGER,
          escapedInitial ? null : initialStart
        );
        const endSnap = snapFrameValue(
          rawStart + durationFrames,
          snapTargets,
          pixelsPerFrame,
          snapEnabled,
          durationFrames,
          Number.MAX_SAFE_INTEGER,
          escapedInitial ? null : initialStart + durationFrames
        );

        let visualStart = rawStart;
        let commitStart = Math.max(0, Math.round(rawStart));
        let snapFrame: number | null = null;
        let edgeFrame = rawStart;

        const startDist =
          startSnap.snapFrame !== null
            ? Math.abs(rawStart - startSnap.snapFrame)
            : Infinity;
        const endDist =
          endSnap.snapFrame !== null
            ? Math.abs(rawStart + durationFrames - endSnap.snapFrame)
            : Infinity;

        if (startDist <= endDist && startSnap.snapFrame !== null) {
          visualStart = startSnap.visualFrame;
          commitStart = startSnap.commitFrame;
          snapFrame = startSnap.snapFrame;
          edgeFrame = startSnap.snapFrame;
        } else if (endSnap.snapFrame !== null) {
          visualStart = endSnap.visualFrame - durationFrames;
          commitStart = endSnap.commitFrame - durationFrames;
          snapFrame = endSnap.snapFrame;
          edgeFrame = endSnap.snapFrame;
        }

        return {
          kind: "audio-move",
          trackId,
          clipId: clip.id,
          initialStart,
          visualStart,
          commitStart,
          durationFrames,
          edgeFrame,
          snapFrame,
        };
      },
      (finalPreview) => {
        if (
          finalPreview.kind === "audio-move" &&
          finalPreview.commitStart !== initialStart
        ) {
          boardActions.moveAudioClip(
            trackId,
            clip.id,
            finalPreview.commitStart,
            true
          );
        }
      }
    );
  };

  const startTrimAudioEdge = (
    e: React.PointerEvent<HTMLDivElement>,
    trackId: string,
    clip: AudioClip,
    edge: "start" | "end",
    locked: boolean
  ) => {
    if (locked) return;
    resumeAudioContext();
    boardActions.selectAudioClip(trackId, clip.id);
    const snapTargets = collectSnapTargets({
      includePanelCuts: true,
      excludeAudioClipId: clip.id,
    });
    const clipRate = getClipPlaybackRate(clip);
    const sourceSpan = clip.durationFrames * clipRate;
    const sourceTotal = Math.max(
      clip.sourceDurationFrames ?? Math.round(clip.sourceInFrame + sourceSpan),
      Math.round(clip.sourceInFrame + sourceSpan)
    );

    // Retime Stretch (0.25x .. 4.0x) when Retime Mode is toggled on for this clip (or Alt+Drag)
    const isRetimeEnabled = retimeClipIds.includes(clip.id);
    const shouldRetime = isRetimeEnabled ? !e.altKey : e.altKey;
    if (shouldRetime) {
      const minDur = Math.max(4, Math.ceil(sourceSpan / 4));
      const maxDur = Math.max(minDur, Math.floor(sourceSpan / 0.25));

      if (edge === "end") {
        const initialEdge = clip.startFrame + clip.durationFrames;
        let escapedInitial = false;
        const initial: ClipTrimPreview = {
          kind: "audio-retime-end",
          trackId,
          clipId: clip.id,
          startFrame: clip.startFrame,
          sourceInFrame: clip.sourceInFrame,
          initialDuration: clip.durationFrames,
          initialRate: clipRate,
          visualDuration: clip.durationFrames,
          commitDuration: clip.durationFrames,
          visualRate: clipRate,
          commitRate: clipRate,
          edgeFrame: initialEdge,
          snapFrame: null,
        };

        beginClipDrag(
          e,
          "is-trimming-ew",
          initial,
          (dx, shiftKey) => {
            if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
              escapedInitial = true;
            }
            const rawEnd = initialEdge + dx / pixelsPerFrame;
            const snapped = snapFrameValue(
              rawEnd,
              snapTargets,
              pixelsPerFrame,
              snapping && !shiftKey,
              clip.startFrame + minDur,
              clip.startFrame + maxDur,
              escapedInitial ? null : initialEdge
            );
            const visualDur = Math.max(4, snapped.visualFrame - clip.startFrame);
            const commitDur = Math.max(4, snapped.commitFrame - clip.startFrame);
            const visualRate = Math.max(0.25, Math.min(4, sourceSpan / visualDur));
            const commitRate = Math.max(
              0.25,
              Math.min(4, Math.round((sourceSpan / commitDur) * 100) / 100)
            );
            return {
              kind: "audio-retime-end",
              trackId,
              clipId: clip.id,
              startFrame: clip.startFrame,
              sourceInFrame: clip.sourceInFrame,
              initialDuration: clip.durationFrames,
              initialRate: clipRate,
              visualDuration: visualDur,
              commitDuration: commitDur,
              visualRate,
              commitRate,
              edgeFrame: snapped.visualFrame,
              snapFrame: snapped.snapFrame,
            };
          },
          (finalPreview) => {
            if (
              finalPreview.kind === "audio-retime-end" &&
              (finalPreview.commitDuration !== clip.durationFrames ||
                Math.abs(finalPreview.commitRate - clipRate) >= 0.01)
            ) {
              boardActions.trimAudioClip(
                trackId,
                clip.id,
                {
                  startFrame: clip.startFrame,
                  durationFrames: finalPreview.commitDuration,
                  sourceInFrame: clip.sourceInFrame,
                  playbackRate: finalPreview.commitRate,
                },
                true
              );
            }
          }
        );
        return;
      }

      // Alt + Drag start edge: anchors right edge and retimes speed
      const clipEnd = clip.startFrame + clip.durationFrames;
      const minStart = Math.max(0, clipEnd - maxDur);
      const maxStart = Math.max(minStart, clipEnd - minDur);
      let escapedInitial = false;
      const initial: ClipTrimPreview = {
        kind: "audio-retime-start",
        trackId,
        clipId: clip.id,
        initialStart: clip.startFrame,
        initialDuration: clip.durationFrames,
        initialSourceIn: clip.sourceInFrame,
        initialRate: clipRate,
        visualStart: clip.startFrame,
        commitStart: clip.startFrame,
        visualDuration: clip.durationFrames,
        commitDuration: clip.durationFrames,
        visualRate: clipRate,
        commitRate: clipRate,
        edgeFrame: clip.startFrame,
        snapFrame: null,
      };

      beginClipDrag(
        e,
        "is-trimming-ew",
        initial,
        (dx, shiftKey) => {
          if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
            escapedInitial = true;
          }
          const rawStart = clip.startFrame + dx / pixelsPerFrame;
          const snapped = snapFrameValue(
            rawStart,
            snapTargets,
            pixelsPerFrame,
            snapping && !shiftKey,
            minStart,
            maxStart,
            escapedInitial ? null : clip.startFrame
          );
          const visualDur = Math.max(4, clipEnd - snapped.visualFrame);
          const commitDur = Math.max(4, clipEnd - snapped.commitFrame);
          const visualRate = Math.max(0.25, Math.min(4, sourceSpan / visualDur));
          const commitRate = Math.max(
            0.25,
            Math.min(4, Math.round((sourceSpan / commitDur) * 100) / 100)
          );
          return {
            kind: "audio-retime-start",
            trackId,
            clipId: clip.id,
            initialStart: clip.startFrame,
            initialDuration: clip.durationFrames,
            initialSourceIn: clip.sourceInFrame,
            initialRate: clipRate,
            visualStart: snapped.visualFrame,
            commitStart: snapped.commitFrame,
            visualDuration: visualDur,
            commitDuration: commitDur,
            visualRate,
            commitRate,
            edgeFrame: snapped.visualFrame,
            snapFrame: snapped.snapFrame,
          };
        },
        (finalPreview) => {
          if (
            finalPreview.kind === "audio-retime-start" &&
            (finalPreview.commitDuration !== clip.durationFrames ||
              Math.abs(finalPreview.commitRate - clipRate) >= 0.01)
          ) {
            boardActions.trimAudioClip(
              trackId,
              clip.id,
              {
                startFrame: finalPreview.commitStart,
                durationFrames: finalPreview.commitDuration,
                sourceInFrame: clip.sourceInFrame,
                playbackRate: finalPreview.commitRate,
              },
              true
            );
          }
        }
      );
      return;
    }

    if (edge === "end") {
      const maxDur = Math.max(
        clip.durationFrames,
        Math.floor((sourceTotal - clip.sourceInFrame) / clipRate)
      );
      const initialEdge = clip.startFrame + clip.durationFrames;
      let escapedInitial = false;
      const initial: ClipTrimPreview = {
        kind: "audio-end",
        trackId,
        clipId: clip.id,
        startFrame: clip.startFrame,
        sourceInFrame: clip.sourceInFrame,
        initialDuration: clip.durationFrames,
        visualDuration: clip.durationFrames,
        commitDuration: clip.durationFrames,
        edgeFrame: initialEdge,
        snapFrame: null,
      };

      beginClipDrag(
        e,
        "is-trimming-ew",
        initial,
        (dx, shiftKey) => {
          if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
            escapedInitial = true;
          }
          const rawEnd = initialEdge + dx / pixelsPerFrame;
          const snapped = snapFrameValue(
            rawEnd,
            snapTargets,
            pixelsPerFrame,
            snapping && !shiftKey,
            clip.startFrame + 4,
            clip.startFrame + maxDur,
            escapedInitial ? null : initialEdge
          );
          return {
            kind: "audio-end",
            trackId,
            clipId: clip.id,
            startFrame: clip.startFrame,
            sourceInFrame: clip.sourceInFrame,
            initialDuration: clip.durationFrames,
            visualDuration: snapped.visualFrame - clip.startFrame,
            commitDuration: snapped.commitFrame - clip.startFrame,
            edgeFrame: snapped.visualFrame,
            snapFrame: snapped.snapFrame,
          };
        },
        (finalPreview) => {
          if (
            finalPreview.kind === "audio-end" &&
            finalPreview.commitDuration !== clip.durationFrames
          ) {
            boardActions.trimAudioClip(
              trackId,
              clip.id,
              {
                startFrame: clip.startFrame,
                durationFrames: finalPreview.commitDuration,
                sourceInFrame: clip.sourceInFrame,
              },
              true
            );
          }
        }
      );
      return;
    }

    // Audio start edge: shifts startFrame & sourceInFrame while keeping the right edge fixed
    const minDelta = Math.max(
      -clip.startFrame,
      -Math.floor(clip.sourceInFrame / clipRate)
    );
    const maxDelta = Math.max(0, clip.durationFrames - 4);
    let escapedInitial = false;
    const initial: ClipTrimPreview = {
      kind: "audio-start",
      trackId,
      clipId: clip.id,
      initialStart: clip.startFrame,
      initialDuration: clip.durationFrames,
      initialSourceIn: clip.sourceInFrame,
      playbackRate: clipRate,
      visualDelta: 0,
      commitDelta: 0,
      edgeFrame: clip.startFrame,
      snapFrame: null,
    };

    beginClipDrag(
      e,
      "is-trimming-ew",
      initial,
      (dx, shiftKey) => {
        if (!escapedInitial && Math.abs(dx) > SNAP_THRESHOLD_PX * 1.25) {
          escapedInitial = true;
        }
        const rawStart = clip.startFrame + dx / pixelsPerFrame;
        const snapped = snapFrameValue(
          rawStart,
          snapTargets,
          pixelsPerFrame,
          snapping && !shiftKey,
          clip.startFrame + minDelta,
          clip.startFrame + maxDelta,
          escapedInitial ? null : clip.startFrame
        );
        return {
          kind: "audio-start",
          trackId,
          clipId: clip.id,
          initialStart: clip.startFrame,
          initialDuration: clip.durationFrames,
          initialSourceIn: clip.sourceInFrame,
          playbackRate: clipRate,
          visualDelta: snapped.visualFrame - clip.startFrame,
          commitDelta: snapped.commitFrame - clip.startFrame,
          edgeFrame: snapped.visualFrame,
          snapFrame: snapped.snapFrame,
        };
      },
      (finalPreview) => {
        if (
          finalPreview.kind === "audio-start" &&
          finalPreview.commitDelta !== 0
        ) {
          boardActions.trimAudioClip(
            trackId,
            clip.id,
            {
              startFrame: clip.startFrame + finalPreview.commitDelta,
              durationFrames: clip.durationFrames - finalPreview.commitDelta,
              sourceInFrame: Math.max(
                0,
                Math.round(clip.sourceInFrame + finalPreview.commitDelta * clipRate)
              ),
            },
            true
          );
        }
      }
    );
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
        sourceDurationFrames: durationFrames,
        gain: 1,
      });
    } catch {
      const fallbackDur = Math.round(project.fps * 3);
      boardActions.addAudioClip(trackId, {
        id: createId("aclip"),
        name: file.name,
        assetPath: file.name,
        peaks: Array.from(
          { length: 48 },
          (_, i) => 0.25 + ((i * 7) % 10) * 0.06
        ),
        startFrame: playheadFrame,
        durationFrames: fallbackDur,
        sourceInFrame: 0,
        sourceDurationFrames: fallbackDur,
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
    clip: AudioClip,
    trackLocked: boolean
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setVolumePopover(null);
    boardActions.selectAudioClip(trackId, clip.id);
    const offset = playheadFrame - clip.startFrame;
    const canSplit =
      !trackLocked && offset >= 4 && clip.durationFrames - offset >= 4;
    const curRate = getClipPlaybackRate(clip);
    const isRetimeEnabled = retimeClipIds.includes(clip.id);
    const menuX = e.clientX;
    const menuY = e.clientY;

    setCtxMenu({
      x: menuX,
      y: menuY,
      entries: [
        {
          label: "Split Audio at Playhead",
          shortcut: "Ctrl+B",
          disabled: !canSplit,
          onSelect: () =>
            boardActions.splitAudioClipAtPlayhead(trackId, clip.id),
        },
        {
          label: "Duplicate Audio Clip",
          disabled: trackLocked,
          onSelect: () => boardActions.duplicateAudioClip(trackId, clip.id),
        },
        { type: "separator" },
        {
          label: "Retime Mode (Drag Edges)",
          checked: isRetimeEnabled,
          disabled: trackLocked,
          onSelect: () => toggleClipRetimeMode(clip.id),
        },
        {
          label: "Adjust Volume...",
          shortcut: `${Math.round(clip.gain * 100)}%`,
          disabled: trackLocked,
          onSelect: () => {
            setVolumePopover({
              trackId,
              clipId: clip.id,
              x: menuX,
              y: menuY,
              initialGain: clip.gain,
              beforeProject: boardActions.getState().project,
            });
          },
        },
        { type: "separator" },
        { type: "label", text: "Speed Presets" },
        ...AUDIO_SPEED_PRESETS.map((rate) => ({
          label: rate === 1 ? "1.0× (Normal)" : `${rate}×`,
          checked: Math.abs(curRate - rate) < 0.01,
          disabled: trackLocked,
          onSelect: () =>
            boardActions.setAudioClipPlaybackRate(trackId, clip.id, rate, true),
        })),
        { type: "separator" },
        {
          label: "Reset Trim & Speed",
          disabled: trackLocked,
          onSelect: () => {
            setRetimeClipIds((prev) => prev.filter((id) => id !== clip.id));
            boardActions.resetAudioClipTrimAndSpeed(trackId, clip.id);
          },
        },
        {
          label: "Delete Audio Clip",
          shortcut: "Del",
          danger: true,
          disabled: trackLocked,
          onSelect: () => {
            setRetimeClipIds((prev) => prev.filter((id) => id !== clip.id));
            boardActions.deleteAudioClip(trackId, clip.id);
          },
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
            title={
              selectedAudioMeta
                ? "Split Selected Audio at Playhead (Ctrl+B)"
                : "Split Panel at Playhead (Ctrl+B)"
            }
            onClick={() => boardActions.splitAtPlayhead()}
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

        {/* Center Transport & Editable Timecode */}
        <div className="tl-transport">
          <input
            ref={timecodeInputRef}
            type="text"
            aria-label="Timeline Timecode"
            className={`tl-timecode tl-timecode-input ${
              isEditingTimecode ? "is-editing" : ""
            } ${timecodeInvalid ? "is-invalid" : ""}`}
            title="Click to highlight & edit timecode (HH:MM:SS:FF, MM:SS, 2.5s, or frame #) · Enter to jump"
            value={
              isEditingTimecode
                ? timecodeDraft
                : formatTimecode(playheadFrame, project.fps)
            }
            spellCheck={false}
            autoComplete="off"
            onFocus={(e) => {
              const currentTc = formatTimecode(playheadFrame, project.fps);
              setTimecodeDraft(currentTc);
              setTimecodeInvalid(false);
              setIsEditingTimecode(true);
              const inputEl = e.currentTarget;
              window.requestAnimationFrame(() => {
                if (
                  document.activeElement === inputEl &&
                  inputEl.selectionStart === inputEl.selectionEnd
                ) {
                  inputEl.select();
                }
              });
            }}
            onChange={(e) => {
              setTimecodeDraft(e.target.value);
              if (timecodeInvalid) setTimecodeInvalid(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitTimecodeEdit(true);
              } else if (e.key === "Escape") {
                e.preventDefault();
                setTimecodeInvalid(false);
                setIsEditingTimecode(false);
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              if (!isEditingTimecode) return;
              const currentTc = formatTimecode(playheadFrame, project.fps);
              if (timecodeDraft.trim() && timecodeDraft.trim() !== currentTc) {
                commitTimecodeEdit(false);
              } else {
                setTimecodeInvalid(false);
                setIsEditingTimecode(false);
              }
            }}
          />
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
              onClick={() => {
                resumeAudioContext();
                boardActions.togglePlaying();
              }}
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
              {trimPreview?.kind === "panel-start-first" &&
                trimPreview.visualTrim > 0.25 && (
                  <div
                    className="tl-trim-ghost"
                    style={{
                      left: frameToX(0),
                      width: trimPreview.visualTrim * pixelsPerFrame,
                    }}
                  />
                )}
              {previewPanels.map((item) => {
                const left = frameToX(item.visualStart);
                const width = Math.max(
                  6,
                  item.visualDuration * pixelsPerFrame - 1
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
                const isTrimmingThis =
                  (trimPreview?.kind === "panel-end" &&
                    trimPreview.panelId === item.panel.id) ||
                  (trimPreview?.kind === "panel-start-first" &&
                    trimPreview.panelId === item.panel.id) ||
                  (trimPreview?.kind === "panel-roll" &&
                    (trimPreview.panelId === item.panel.id ||
                      trimPreview.prevPanelId === item.panel.id));
                const isStartActive =
                  (trimPreview?.kind === "panel-roll" &&
                    trimPreview.panelId === item.panel.id) ||
                  (trimPreview?.kind === "panel-start-first" &&
                    trimPreview.panelId === item.panel.id);
                const isEndActive =
                  (trimPreview?.kind === "panel-end" &&
                    trimPreview.panelId === item.panel.id) ||
                  (trimPreview?.kind === "panel-roll" &&
                    trimPreview.prevPanelId === item.panel.id);
                const isCompact = width < 88;
                const isNarrow = width < 44;

                return (
                  <div
                    key={item.panel.id}
                    draggable={
                      !videoTrackLocked && !draggingKfInfo && !trimPreview
                    }
                    className={`tl-panel-clip ${isSelected ? "is-selected" : ""} ${
                      isTrimmingThis ? "is-trimming" : ""
                    } ${isCompact ? "is-compact" : ""} ${
                      isNarrow ? "is-narrow" : ""
                    } ${isDropBefore ? "drop-before" : ""} ${
                      isDropAfter ? "drop-after" : ""
                    }`}
                    style={{ left, width }}
                    onClick={() => {
                      if (suppressClipClickRef.current) return;
                      boardActions.selectPanel(item.panel.id, true);
                    }}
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
                      if (
                        trimPreview ||
                        (e.target instanceof HTMLElement &&
                          e.target.closest(".clip-trim-handle"))
                      ) {
                        e.preventDefault();
                        return;
                      }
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
                      <PanelClipThumbnail
                        panel={item.panel}
                        projectWidth={project.resolution.width}
                        projectHeight={project.resolution.height}
                      />
                      <div className="clip-meta">
                        <span className="clip-title">
                          SC{item.sceneNumber} · P{item.panel.name}
                        </span>
                        <span className="clip-dur">
                          {item.displayDuration}f (
                          {(item.displayDuration / project.fps).toFixed(1)}s)
                        </span>
                      </div>
                    </div>

                    {/* Left-edge (start) trim / rolling cut handle */}
                    {!videoTrackLocked && (
                      <div
                        draggable={false}
                        className={`clip-trim-handle is-start ${
                          isStartActive ? "is-active" : ""
                        }`}
                        title={
                          item.index > 0
                            ? "Drag to roll cut point (Hold Shift to bypass snap)"
                            : "Drag to trim panel start (Hold Shift to bypass snap)"
                        }
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => startTrimPanelStart(e, item.index)}
                      />
                    )}

                    {/* Right-edge (end) ripple trim handle */}
                    {!videoTrackLocked && (
                      <div
                        draggable={false}
                        className={`clip-trim-handle is-end ${
                          isEndActive ? "is-active" : ""
                        }`}
                        title="Drag to trim panel duration (Hold Shift to bypass snap)"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) =>
                          startTrimPanelEnd(
                            e,
                            item.panel.id,
                            item.startFrame,
                            item.panel.durationFrames
                          )
                        }
                      />
                    )}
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
              {previewPanels.map((item) => {
                const maxKfFrame = Math.max(0, item.visualDuration - 1);
                const sorted = [...item.panel.cameraKeyframes]
                  .map((kf) => ({
                    ...kf,
                    visualFrame: Math.max(
                      0,
                      Math.min(maxKfFrame, kf.frame + item.keyframeShift)
                    ),
                  }))
                  .sort((a, b) => a.visualFrame - b.visualFrame);
                const firstKf = sorted[0];
                const lastKf = sorted[sorted.length - 1];
                return (
                  <div key={`cam-span-${item.panel.id}`}>
                    {/* Faint panel cut tick */}
                    <div
                      className="cam-panel-divider"
                      style={{ left: frameToX(item.visualStart) }}
                    />
                    {/* Connecting interpolation bar between first & last keyframe */}
                    {firstKf &&
                      lastKf &&
                      lastKf.visualFrame > firstKf.visualFrame && (
                        <div
                          className="cam-interp-bar"
                          style={{
                            left: frameToX(
                              item.visualStart + firstKf.visualFrame
                            ),
                            width:
                              (lastKf.visualFrame - firstKf.visualFrame) *
                              pixelsPerFrame,
                          }}
                        />
                      )}
                    {/* Exact frame-centered keyframe diamonds */}
                    {sorted.map((kf) => {
                      const globalFrame = item.visualStart + kf.visualFrame;
                      const isAtPlayhead =
                        !trimPreview && playheadFrame === item.startFrame + kf.frame;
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
                          title={`SC${item.sceneNumber} P${item.panel.name} · f${kf.frame} (Timeline f${item.startFrame + kf.frame}) · ${Math.round(kf.zoom * 100)}% (${kf.easing}) · Drag to move · Alt+Drag to duplicate`}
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
                  const baseRate = getClipPlaybackRate(clip);
                  let visualStart = clip.startFrame;
                  let visualDuration = clip.durationFrames;
                  let visualSourceIn = clip.sourceInFrame;
                  let visualRate = baseRate;
                  let isTrimmingAudio = false;
                  let isAudioStartActive = false;
                  let isAudioEndActive = false;

                  if (
                    trimPreview &&
                    (trimPreview.kind === "audio-move" ||
                      trimPreview.kind === "audio-start" ||
                      trimPreview.kind === "audio-end" ||
                      trimPreview.kind === "audio-retime-end" ||
                      trimPreview.kind === "audio-retime-start") &&
                    trimPreview.trackId === track.id &&
                    trimPreview.clipId === clip.id
                  ) {
                    isTrimmingAudio = true;
                    if (trimPreview.kind === "audio-move") {
                      visualStart = trimPreview.visualStart;
                    } else if (trimPreview.kind === "audio-end") {
                      visualDuration = trimPreview.visualDuration;
                      isAudioEndActive = true;
                    } else if (trimPreview.kind === "audio-start") {
                      visualStart = clip.startFrame + trimPreview.visualDelta;
                      visualDuration =
                        clip.durationFrames - trimPreview.visualDelta;
                      visualSourceIn = Math.max(
                        0,
                        clip.sourceInFrame +
                          trimPreview.visualDelta * trimPreview.playbackRate
                      );
                      isAudioStartActive = true;
                    } else if (trimPreview.kind === "audio-retime-end") {
                      visualDuration = trimPreview.visualDuration;
                      visualRate = trimPreview.visualRate;
                      isAudioEndActive = true;
                    } else if (trimPreview.kind === "audio-retime-start") {
                      visualStart = trimPreview.visualStart;
                      visualDuration = trimPreview.visualDuration;
                      visualRate = trimPreview.visualRate;
                      isAudioStartActive = true;
                    }
                  }

                  const isAudioSelected =
                    selectedAudioClip?.trackId === track.id &&
                    selectedAudioClip?.clipId === clip.id;
                  const isRetimeEnabled = retimeClipIds.includes(clip.id);
                  const left = frameToX(visualStart);
                  const width = Math.max(
                    6,
                    visualDuration * pixelsPerFrame - 1
                  );
                  const hasSourceDuration =
                    typeof clip.sourceDurationFrames === "number" &&
                    clip.sourceDurationFrames > 0;
                  const waveformStyle = hasSourceDuration
                    ? {
                        width:
                          (clip.sourceDurationFrames! / visualRate) *
                          pixelsPerFrame,
                        transform: `translateX(${-(visualSourceIn / visualRate) * pixelsPerFrame}px)`,
                      }
                    : undefined;

                  return (
                    <div
                      key={clip.id}
                      className={`tl-audio-clip ${
                        isAudioSelected ? "is-selected" : ""
                      } ${isRetimeEnabled ? "is-retime-mode" : ""} ${
                        isTrimmingAudio ? "is-trimming" : ""
                      } ${width < 44 ? "is-narrow" : ""}`}
                      style={{ left, width }}
                      title={`${clip.name} (${Number(visualRate.toFixed(2))}× · ${Math.round(clip.gain * 100)}%) · ${
                        isRetimeEnabled
                          ? "Retime Mode ON: drag edges to retime · Right-click for options"
                          : "Drag edges to trim · Right-click for Retime, Volume & Cut"
                      }`}
                      onPointerDown={(e) => {
                        if (
                          e.target instanceof HTMLElement &&
                          e.target.closest(".clip-trim-handle")
                        ) {
                          return;
                        }
                        resumeAudioContext();
                        boardActions.selectAudioClip(track.id, clip.id);
                        startDragAudioClip(e, track.id, clip, track.locked);
                      }}
                      onContextMenu={(e) =>
                        openAudioClipMenu(e, track.id, clip, track.locked)
                      }
                    >
                      <div className="audio-clip-header">
                        <span className="audio-clip-name">{clip.name}</span>
                        {(isRetimeEnabled || Math.abs(visualRate - 1) >= 0.01) && (
                          <span
                            className={`audio-speed-badge ${
                              isRetimeEnabled ? "is-retime" : ""
                            }`}
                          >
                            {isRetimeEnabled
                              ? `Retime ${Number(visualRate.toFixed(2))}×`
                              : `${Number(visualRate.toFixed(2))}×`}
                          </span>
                        )}
                      </div>
                      <div
                        className="audio-waveform"
                        style={waveformStyle}
                      >
                        {clip.peaks.map((pk, idx) => (
                          <span
                            key={idx}
                            className="wave-bar"
                            style={{ height: `${Math.max(12, pk * 100)}%` }}
                          />
                        ))}
                      </div>

                      {!track.locked && (
                        <>
                          <div
                            draggable={false}
                            className={`clip-trim-handle is-start is-audio ${
                              isRetimeEnabled ? "is-retime" : ""
                            } ${isAudioStartActive ? "is-active" : ""}`}
                            title={
                              isRetimeEnabled
                                ? "Retime Mode: drag start edge to stretch/compress speed"
                                : "Drag to trim audio start · Right-click for Retime Mode"
                            }
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                            }}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) =>
                              startTrimAudioEdge(
                                e,
                                track.id,
                                clip,
                                "start",
                                track.locked
                              )
                            }
                          />
                          <div
                            draggable={false}
                            className={`clip-trim-handle is-end is-audio ${
                              isRetimeEnabled ? "is-retime" : ""
                            } ${isAudioEndActive ? "is-active" : ""}`}
                            title={
                              isRetimeEnabled
                                ? "Retime Mode: drag end edge to stretch/compress speed"
                                : "Drag to trim audio end · Right-click for Retime Mode"
                            }
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                            }}
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) =>
                              startTrimAudioEdge(
                                e,
                                track.id,
                                clip,
                                "end",
                                track.locked
                              )
                            }
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

            {/* Magnetic Snap Guide Line */}
            {trimPreview?.snapFrame !== null &&
              trimPreview?.snapFrame !== undefined && (
                <div
                  className="tl-snap-guide"
                  style={{
                    transform: `translateX(${frameToX(trimPreview.snapFrame)}px)`,
                  }}
                />
              )}

            {/* Live Trim / Slide HUD Readout */}
            {trimPreview && (
              <div
                className="tl-trim-hud"
                style={{
                  left: Math.max(52, frameToX(trimPreview.edgeFrame)),
                }}
              >
                {trimPreview.kind === "panel-end" && (
                  <>
                    {trimPreview.commitDuration}f ·{" "}
                    {(trimPreview.commitDuration / project.fps).toFixed(1)}s (
                    {formatSignedFrames(
                      trimPreview.commitDuration - trimPreview.initialDuration
                    )}
                    )
                  </>
                )}
                {trimPreview.kind === "panel-roll" && (
                  <>
                    Cut f{Math.round(trimPreview.edgeFrame)} (
                    {formatSignedFrames(trimPreview.commitDelta)})
                  </>
                )}
                {trimPreview.kind === "panel-start-first" && (
                  <>
                    {trimPreview.initialDuration - trimPreview.commitTrim}f ·{" "}
                    {(
                      (trimPreview.initialDuration - trimPreview.commitTrim) /
                      project.fps
                    ).toFixed(1)}
                    s ({formatSignedFrames(-trimPreview.commitTrim)})
                  </>
                )}
                {trimPreview.kind === "audio-move" && (
                  <>
                    f{trimPreview.commitStart} ·{" "}
                    {formatTimecode(trimPreview.commitStart, project.fps)}
                  </>
                )}
                {trimPreview.kind === "audio-end" && (
                  <>
                    {trimPreview.commitDuration}f ·{" "}
                    {(trimPreview.commitDuration / project.fps).toFixed(1)}s (
                    {formatSignedFrames(
                      trimPreview.commitDuration - trimPreview.initialDuration
                    )}
                    )
                  </>
                )}
                {trimPreview.kind === "audio-start" && (
                  <>
                    {trimPreview.initialDuration - trimPreview.commitDelta}f ·{" "}
                    {(
                      (trimPreview.initialDuration - trimPreview.commitDelta) /
                      project.fps
                    ).toFixed(1)}
                    s ({formatSignedFrames(-trimPreview.commitDelta)})
                  </>
                )}
                {(trimPreview.kind === "audio-retime-end" ||
                  trimPreview.kind === "audio-retime-start") && (
                  <>
                    Retime {trimPreview.commitRate.toFixed(2)}× ·{" "}
                    {trimPreview.commitDuration}f (
                    {(trimPreview.commitDuration / project.fps).toFixed(1)}s)
                  </>
                )}
              </div>
            )}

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

      {volumePopover && (() => {
        const track = project.audioTracks.find(
          (t) => t.id === volumePopover.trackId
        );
        const clip = track?.clips.find((c) => c.id === volumePopover.clipId);
        if (!clip) return null;
        const pct = Math.round(clip.gain * 100);
        return createPortal(
          <div
            ref={volumePopoverRef}
            className="floating-popover audio-volume-popover"
            style={{
              left: volumePopoverPos?.left ?? volumePopover.x,
              top: volumePopoverPos?.top ?? volumePopover.y,
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="popover-header">
              <span className="audio-vol-title">
                <Volume2 size={12} />
                <span title={clip.name}>{clip.name}</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close Volume Popover"
                onClick={closeVolumePopover}
              >
                <X size={13} />
              </button>
            </div>
            <div className="popover-body">
              <div className="pop-field">
                <div className="pop-label-row">
                  <span className="field-label">Clip Volume</span>
                  <span className="field-val">{pct}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Adjust Clip Volume"
                  min={0}
                  max={200}
                  step={1}
                  value={pct}
                  onChange={(e) =>
                    boardActions.setAudioClipGain(
                      volumePopover.trackId,
                      volumePopover.clipId,
                      Number(e.target.value) / 100,
                      false
                    )
                  }
                />
              </div>
              <div className="audio-vol-presets">
                {AUDIO_VOLUME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`audio-vol-pill ${
                      Math.abs(pct - preset) <= 1 ? "is-active" : ""
                    }`}
                    onClick={() =>
                      boardActions.setAudioClipGain(
                        volumePopover.trackId,
                        volumePopover.clipId,
                        preset / 100,
                        false
                      )
                    }
                  >
                    {preset === 0 ? "Mute" : `${preset}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </section>
  );
}
