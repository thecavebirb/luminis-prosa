import { useEffect, useRef } from "react";
import {
  boardActions,
  getTotalFrames,
  useBoardStore,
} from "../store/useBoardStore";
import {
  preloadProjectAudioBuffers,
  resumeAudioContext,
  scrubAudioAtFrame,
  startPlaybackAudio,
  stopPlaybackAudio,
  stopScrubAudio,
} from "./audioEngine";

/**
 * Drives frame-accurate animatic playback at `project.fps * playbackRate`
 * (supports DaVinci Resolve J/K/L forward & reverse shuttle speeds) alongside
 * synchronized Web Audio playback and frame scrubbing while paused.
 */
export function usePlaybackEngine(): void {
  const isPlaying = useBoardStore((s) => s.isPlaying);
  const playbackRate = useBoardStore((s) => s.playbackRate);
  const playheadFrame = useBoardStore((s) => s.playheadFrame);
  const projectId = useBoardStore((s) => s.project.id);
  const fps = useBoardStore((s) => s.project.fps);
  const audioTracks = useBoardStore((s) => s.project.audioTracks);

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const frameAccumRef = useRef<number>(0);
  const lastEngineFrameRef = useRef<number>(playheadFrame);
  const prevPlayheadRef = useRef<number>(playheadFrame);
  const prevProjectIdRef = useRef<string>(projectId);

  // Preload decoded AudioBuffers whenever audio tracks change (import or project load)
  useEffect(() => {
    preloadProjectAudioBuffers(boardActions.getState().project);
  }, [projectId, audioTracks]);

  // Scrub audio snippet when user scrubs/steps playhead while paused
  useEffect(() => {
    if (prevProjectIdRef.current !== projectId) {
      prevProjectIdRef.current = projectId;
      prevPlayheadRef.current = playheadFrame;
      stopPlaybackAudio();
      stopScrubAudio();
      return;
    }

    const prevFrame = prevPlayheadRef.current;
    prevPlayheadRef.current = playheadFrame;

    if (!isPlaying && playheadFrame !== prevFrame) {
      scrubAudioAtFrame(boardActions.getState().project, playheadFrame);
    }
  }, [playheadFrame, isPlaying, projectId]);

  // Reschedule live audio immediately if user jumps playhead or edits audio tracks during playback
  useEffect(() => {
    if (!isPlaying) return;
    const isExternalJump = Math.abs(playheadFrame - lastEngineFrameRef.current) > 1;
    if (isExternalJump) {
      frameAccumRef.current = playheadFrame;
      lastEngineFrameRef.current = playheadFrame;
      lastTimeRef.current = performance.now();
      const s = boardActions.getState();
      startPlaybackAudio(s.project, playheadFrame, s.playbackRate || 1, () => {
        const cur = boardActions.getState();
        if (cur.isPlaying) {
          startPlaybackAudio(cur.project, cur.playheadFrame, cur.playbackRate || 1);
        }
      });
    }
  }, [playheadFrame, isPlaying]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopPlaybackAudio();
      return;
    }

    resumeAudioContext();
    const initialState = boardActions.getState();
    lastTimeRef.current = performance.now();
    frameAccumRef.current = initialState.playheadFrame;
    lastEngineFrameRef.current = initialState.playheadFrame;

    const rescheduleAudio = (atFrame: number, rate: number) => {
      startPlaybackAudio(boardActions.getState().project, atFrame, rate, () => {
        const cur = boardActions.getState();
        if (cur.isPlaying) {
          startPlaybackAudio(cur.project, cur.playheadFrame, cur.playbackRate || 1);
        }
      });
    };

    rescheduleAudio(initialState.playheadFrame, initialState.playbackRate || 1);

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const current = boardActions.getState();
      const total = getTotalFrames(current.project);
      const rate = current.playbackRate || 1;
      frameAccumRef.current += dtSec * current.project.fps * rate;

      let looped = false;
      if (rate > 0 && frameAccumRef.current >= total) {
        if (current.isLooping) {
          frameAccumRef.current = frameAccumRef.current % total;
          looped = true;
        } else {
          lastEngineFrameRef.current = total - 1;
          boardActions.setPlayheadFrame(total - 1, true);
          boardActions.setPlaying(false);
          stopPlaybackAudio();
          return;
        }
      } else if (rate < 0 && frameAccumRef.current < 0) {
        if (current.isLooping) {
          frameAccumRef.current =
            ((frameAccumRef.current % total) + total) % total;
        } else {
          lastEngineFrameRef.current = 0;
          boardActions.setPlayheadFrame(0, true);
          boardActions.setPlaying(false);
          stopPlaybackAudio();
          return;
        }
      }

      const nextFrame = Math.max(
        0,
        Math.min(total - 1, Math.floor(frameAccumRef.current))
      );
      if (nextFrame !== current.playheadFrame) {
        lastEngineFrameRef.current = nextFrame;
        boardActions.setPlayheadFrame(nextFrame, true);
        if (rate < 0) {
          scrubAudioAtFrame(current.project, nextFrame);
        }
      }

      if (looped && rate > 0) {
        rescheduleAudio(nextFrame, rate);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopPlaybackAudio();
    };
  }, [isPlaying, playbackRate, fps, audioTracks]);
}
