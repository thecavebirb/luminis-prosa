import { useEffect, useRef } from "react";
import {
  boardActions,
  getTotalFrames,
  useBoardStore,
} from "../store/useBoardStore";

/**
 * Drives frame-accurate animatic playback at `project.fps * playbackRate`
 * (supports DaVinci Resolve J/K/L forward & reverse shuttle speeds).
 */
export function usePlaybackEngine(): void {
  const isPlaying = useBoardStore((s) => s.isPlaying);
  const fps = useBoardStore((s) => s.project.fps);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const frameAccumRef = useRef<number>(0);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastTimeRef.current = performance.now();
    frameAccumRef.current = boardActions.getState().playheadFrame;

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const current = boardActions.getState();
      const total = getTotalFrames(current.project);
      const rate = current.playbackRate || 1;
      frameAccumRef.current += dtSec * current.project.fps * rate;

      if (rate > 0 && frameAccumRef.current >= total) {
        if (current.isLooping) {
          frameAccumRef.current = frameAccumRef.current % total;
        } else {
          boardActions.setPlayheadFrame(total - 1, true);
          boardActions.setPlaying(false);
          return;
        }
      } else if (rate < 0 && frameAccumRef.current < 0) {
        if (current.isLooping) {
          frameAccumRef.current =
            ((frameAccumRef.current % total) + total) % total;
        } else {
          boardActions.setPlayheadFrame(0, true);
          boardActions.setPlaying(false);
          return;
        }
      }

      const nextFrame = Math.max(
        0,
        Math.min(total - 1, Math.floor(frameAccumRef.current))
      );
      if (nextFrame !== current.playheadFrame) {
        boardActions.setPlayheadFrame(nextFrame, true);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, fps]);
}
