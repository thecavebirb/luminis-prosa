import type { AudioClip, BoardProject } from "../types/board";

export function getClipPlaybackRate(clip: Pick<AudioClip, "playbackRate">): number {
  const raw = Number(clip.playbackRate);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.max(0.25, Math.min(4, raw));
}

let sharedCtx: AudioContext | null = null;
const decodedBufferCache = new Map<string, AudioBuffer>();
const pendingDecodeCache = new Map<string, Promise<AudioBuffer | null>>();

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

let activePlaybackVoices: ActiveVoice[] = [];
let activeScrubVoices: ActiveVoice[] = [];
let lastScrubTimeMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function resumeAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

export function cacheDecodedAudioBuffer(
  objectUrl: string,
  buffer: AudioBuffer
): void {
  decodedBufferCache.set(objectUrl, buffer);
}

export function preloadAudioBuffer(
  objectUrl: string
): Promise<AudioBuffer | null> {
  const existing = decodedBufferCache.get(objectUrl);
  if (existing) return Promise.resolve(existing);

  const inflight = pendingDecodeCache.get(objectUrl);
  if (inflight) return inflight;

  const ctx = getAudioContext();
  if (!ctx) return Promise.resolve(null);

  const task = fetch(objectUrl)
    .then((resp) => resp.arrayBuffer())
    .then((buf) => ctx.decodeAudioData(buf))
    .then((decoded) => {
      decodedBufferCache.set(objectUrl, decoded);
      pendingDecodeCache.delete(objectUrl);
      return decoded;
    })
    .catch(() => {
      pendingDecodeCache.delete(objectUrl);
      return null;
    });

  pendingDecodeCache.set(objectUrl, task);
  return task;
}

export function preloadProjectAudioBuffers(project: BoardProject): void {
  for (const track of project.audioTracks) {
    for (const clip of track.clips) {
      if (clip.objectUrl && !decodedBufferCache.has(clip.objectUrl)) {
        void preloadAudioBuffer(clip.objectUrl);
      }
    }
  }
}

function stopVoices(voices: ActiveVoice[]): void {
  for (const v of voices) {
    try {
      v.source.onended = null;
      v.source.stop();
    } catch {
      // already ended
    }
    try {
      v.source.disconnect();
      v.gain.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
}

export function stopPlaybackAudio(): void {
  if (activePlaybackVoices.length === 0) return;
  stopVoices(activePlaybackVoices);
  activePlaybackVoices = [];
}

export function stopScrubAudio(): void {
  if (activeScrubVoices.length === 0) return;
  stopVoices(activeScrubVoices);
  activeScrubVoices = [];
}

function getAudibleTracks(project: BoardProject) {
  const anySolo = project.audioTracks.some((t) => t.solo);
  return project.audioTracks.filter((t) => {
    if (t.muted) return false;
    if (anySolo && !t.solo) return false;
    return t.clips.length > 0;
  });
}

/**
 * Schedules all audible timeline audio clips starting from `fromFrame`
 * at `transportRate` (> 0). Calls `onDecodedReady` if any clip finishes
 * async decoding so playback can reschedule immediately.
 */
export function startPlaybackAudio(
  project: BoardProject,
  fromFrame: number,
  transportRate: number,
  onDecodedReady?: () => void
): void {
  stopScrubAudio();
  stopPlaybackAudio();

  if (transportRate <= 0) return;

  const tracks = getAudibleTracks(project);
  if (tracks.length === 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  const fps = Math.max(1, project.fps);
  const now = ctx.currentTime;
  let notifiedDecode = false;

  for (const track of tracks) {
    for (const clip of track.clips) {
      if (!clip.objectUrl) continue;
      const clipEnd = clip.startFrame + clip.durationFrames;
      if (fromFrame >= clipEnd) continue;

      const buffer = decodedBufferCache.get(clip.objectUrl);
      if (!buffer) {
        void preloadAudioBuffer(clip.objectUrl).then((decoded) => {
          if (decoded && onDecodedReady && !notifiedDecode) {
            notifiedDecode = true;
            onDecodedReady();
          }
        });
        continue;
      }

      const clipRate = getClipPlaybackRate(clip);
      const effectiveRate = Math.max(0.1, Math.min(8, clipRate * transportRate));

      let delaySec = 0;
      let sourceOffsetSec = 0;
      let sourceDurSec = 0;

      if (fromFrame < clip.startFrame) {
        delaySec = (clip.startFrame - fromFrame) / (fps * transportRate);
        sourceOffsetSec = Math.max(0, clip.sourceInFrame / fps);
        sourceDurSec = (clip.durationFrames * clipRate) / fps;
      } else {
        const elapsedFrames = fromFrame - clip.startFrame;
        const remainingFrames = clip.durationFrames - elapsedFrames;
        delaySec = 0;
        sourceOffsetSec = Math.max(
          0,
          (clip.sourceInFrame + elapsedFrames * clipRate) / fps
        );
        sourceDurSec = (remainingFrames * clipRate) / fps;
      }

      if (sourceOffsetSec >= buffer.duration - 0.005 || sourceDurSec <= 0.005) {
        continue;
      }

      const clampedSourceDur = Math.min(
        sourceDurSec,
        Math.max(0.005, buffer.duration - sourceOffsetSec)
      );

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = effectiveRate;

      const gain = ctx.createGain();
      const targetGain = Math.max(0, Math.min(2, track.volume * clip.gain));
      const startAt = now + Math.max(0, delaySec);
      // Tiny 4ms anti-click ramp on start
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(targetGain, startAt + 0.004);

      source.connect(gain);
      gain.connect(ctx.destination);

      const voice: ActiveVoice = { source, gain };
      source.onended = () => {
        activePlaybackVoices = activePlaybackVoices.filter((v) => v !== voice);
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      try {
        source.start(startAt, sourceOffsetSec, clampedSourceDur);
        activePlaybackVoices.push(voice);
      } catch {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }
}

/**
 * Plays a short windowed scrub grain (~65ms) at `frame` when the user scrubs
 * the ruler or steps frame-by-frame while paused.
 */
export function scrubAudioAtFrame(
  project: BoardProject,
  frame: number
): void {
  const tracks = getAudibleTracks(project);
  if (tracks.length === 0) return;

  const nowMs = performance.now();
  if (nowMs - lastScrubTimeMs < 38) return;
  lastScrubTimeMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  stopScrubAudio();

  const fps = Math.max(1, project.fps);
  const now = ctx.currentTime;
  const grainPlaySec = Math.max(0.045, Math.min(0.085, 1.4 / fps));

  for (const track of tracks) {
    for (const clip of track.clips) {
      if (!clip.objectUrl) continue;
      if (frame < clip.startFrame || frame >= clip.startFrame + clip.durationFrames) {
        continue;
      }

      const buffer = decodedBufferCache.get(clip.objectUrl);
      if (!buffer) {
        void preloadAudioBuffer(clip.objectUrl);
        continue;
      }

      const clipRate = getClipPlaybackRate(clip);
      const elapsedFrames = frame - clip.startFrame;
      const sourceOffsetSec = Math.max(
        0,
        (clip.sourceInFrame + elapsedFrames * clipRate) / fps
      );
      if (sourceOffsetSec >= buffer.duration - 0.005) continue;

      const sourceGrainDur = Math.min(
        grainPlaySec * clipRate,
        buffer.duration - sourceOffsetSec
      );
      if (sourceGrainDur <= 0.005) continue;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = clipRate;

      const gain = ctx.createGain();
      const peakGain = Math.max(0, Math.min(2, track.volume * clip.gain * 0.9));
      const realDur = sourceGrainDur / clipRate;
      const fadeIn = Math.min(0.006, realDur * 0.2);
      const fadeOut = Math.min(0.016, realDur * 0.35);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + fadeIn);
      gain.gain.setValueAtTime(peakGain, now + Math.max(fadeIn, realDur - fadeOut));
      gain.gain.linearRampToValueAtTime(0.0001, now + realDur);

      source.connect(gain);
      gain.connect(ctx.destination);

      const voice: ActiveVoice = { source, gain };
      source.onended = () => {
        activeScrubVoices = activeScrubVoices.filter((v) => v !== voice);
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      try {
        source.start(now, sourceOffsetSec, sourceGrainDur);
        activeScrubVoices.push(voice);
      } catch {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }
}
