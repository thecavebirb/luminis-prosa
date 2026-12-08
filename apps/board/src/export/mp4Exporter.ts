import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { preloadProjectImages } from "../canvas/imageCache";
import { findPanelAtFrame, flattenPanels, getTotalFrames } from "../store/useBoardStore";
import type { BoardProject } from "../types/board";
import { renderExportFrame } from "./frameRenderer";

export type Mp4ResolutionPreset = "native" | "1080p" | "720p" | "540p";
export type Mp4QualityPreset = "high" | "standard" | "draft";

export interface Mp4ExportOptions {
  resolutionPreset: Mp4ResolutionPreset;
  quality: Mp4QualityPreset;
  includeAudio: boolean;
  burnInPanelCode: boolean;
  burnInTimecode: boolean;
  burnInDialogue: boolean;
  showSafeGuides: boolean;
  onProgress?: (progress: number, status: string) => void;
  signal?: AbortSignal;
}

export interface Mp4ExportResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  includedAudio: boolean;
  audioWarning?: string;
}

const BITRATE_MAP: Record<Mp4QualityPreset, number> = {
  high: 8_000_000,
  standard: 4_500_000,
  draft: 2_000_000,
};

function makeEven(n: number): number {
  const rounded = Math.max(16, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function resolveMp4Dimensions(
  project: BoardProject,
  preset: Mp4ResolutionPreset
): { width: number; height: number } {
  const srcW = project.resolution.width;
  const srcH = project.resolution.height;
  if (preset === "native") {
    return { width: makeEven(srcW), height: makeEven(srcH) };
  }
  const targetShort = preset === "1080p" ? 1080 : preset === "720p" ? 720 : 540;
  const isLandscape = srcW >= srcH;
  if (isLandscape) {
    const scale = targetShort / Math.max(1, srcH);
    return {
      width: makeEven(srcW * scale),
      height: makeEven(targetShort),
    };
  }
  const scale = targetShort / Math.max(1, srcW);
  return {
    width: makeEven(targetShort),
    height: makeEven(srcH * scale),
  };
}

async function pickSupportedH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;

  const codecs = [
    "avc1.640033", // High Profile L5.1 (Scope 2560x1080 & 4K)
    "avc1.64002a", // High Profile L4.2 (1080p60)
    "avc1.640028", // High Profile L4.0 (1080p30)
    "avc1.4d002a", // Main Profile L4.2
    "avc1.4d0028", // Main Profile L4.0
    "avc1.420028", // Baseline L4.0
    "avc1.42001f", // Baseline L3.1
    "avc1.42E01E", // Constrained Baseline L3.0
  ];

  for (const codec of codecs) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      avc: { format: "avc" },
    };
    try {
      const support = await VideoEncoder.isConfigSupported(cfg);
      if (support.supported) {
        return support.config ?? cfg;
      }
    } catch {
      // try next profile
    }
  }
  return null;
}

async function mixTimelineAudio(
  project: BoardProject,
  totalFrames: number
): Promise<AudioBuffer | null> {
  const anySolo = project.audioTracks.some((t) => t.solo);
  const activeTracks = project.audioTracks.filter((t) => {
    if (t.muted) return false;
    if (anySolo && !t.solo) return false;
    return t.clips.some((c) => !!c.objectUrl);
  });

  if (activeTracks.length === 0) return null;

  const sampleRate = 48000;
  const durationSec = Math.max(0.1, totalFrames / Math.max(1, project.fps));
  const totalSamples = Math.ceil(durationSec * sampleRate);
  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

  const decodedCache = new Map<string, AudioBuffer>();
  let scheduledAny = false;

  for (const track of activeTracks) {
    for (const clip of track.clips) {
      if (!clip.objectUrl) continue;
      try {
        let audioBuf = decodedCache.get(clip.objectUrl);
        if (!audioBuf) {
          const resp = await fetch(clip.objectUrl);
          const arrBuf = await resp.arrayBuffer();
          audioBuf = await offlineCtx.decodeAudioData(arrBuf);
          decodedCache.set(clip.objectUrl, audioBuf);
        }
        const clipRate = Math.max(
          0.25,
          Math.min(4, Number(clip.playbackRate) || 1)
        );
        const source = offlineCtx.createBufferSource();
        source.buffer = audioBuf;
        source.playbackRate.value = clipRate;
        const gainNode = offlineCtx.createGain();
        gainNode.gain.value = Math.max(0, track.volume * clip.gain);
        source.connect(gainNode);
        gainNode.connect(offlineCtx.destination);

        const startSec = Math.max(0, clip.startFrame / project.fps);
        const offsetSec = Math.max(0, clip.sourceInFrame / project.fps);
        const sourceDurSec = Math.max(
          0.02,
          (clip.durationFrames * clipRate) / project.fps
        );
        if (offsetSec < audioBuf.duration - 0.005) {
          source.start(
            startSec,
            offsetSec,
            Math.min(sourceDurSec, audioBuf.duration - offsetSec)
          );
          scheduledAny = true;
        }
      } catch {
        // skip unreadable audio clip gracefully
      }
    }
  }

  if (!scheduledAny) return null;
  return await offlineCtx.startRendering();
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Exports the entire storyboard animatic (with interpolated camera moves,
 * burn-ins, and mixed audio tracks) as a real H.264/AAC `.mp4` file via WebCodecs + mp4-muxer.
 */
export async function generateAnimaticMp4Bytes(
  project: BoardProject,
  options: Mp4ExportOptions
): Promise<Mp4ExportResult> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    throw new Error(
      "WebCodecs VideoEncoder is not available in this runtime. Please use Chrome, Edge, or the Luminis Board desktop app."
    );
  }

  const flattened = flattenPanels(project);
  if (flattened.length === 0) {
    throw new Error("Storyboard has no panels to export.");
  }

  await preloadProjectImages(project);

  const fps = Math.max(1, Math.round(project.fps));
  const totalFrames = getTotalFrames(project);
  const { width, height } = resolveMp4Dimensions(
    project,
    options.resolutionPreset
  );
  const bitrate = BITRATE_MAP[options.quality];

  const videoConfig = await pickSupportedH264Config(width, height, fps, bitrate);
  if (!videoConfig) {
    throw new Error(
      `No supported H.264 encoder profile found for ${width}x${height} @ ${fps}fps. Try 1080p or 720p.`
    );
  }

  // Optional Audio Mix & AAC support check
  let mixedAudio: AudioBuffer | null = null;
  let audioConfig: AudioEncoderConfig | null = null;
  let audioWarning: string | undefined;

  if (options.includeAudio) {
    options.onProgress?.(0.03, "Checking timeline audio tracks...");
    mixedAudio = await mixTimelineAudio(project, totalFrames);
    if (mixedAudio && typeof AudioEncoder !== "undefined") {
      const candidateAudio: AudioEncoderConfig = {
        codec: "mp4a.40.2",
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      };
      try {
        const support = await AudioEncoder.isConfigSupported(candidateAudio);
        if (support.supported) {
          audioConfig = support.config ?? candidateAudio;
        } else {
          audioWarning =
            "AAC audio encoding is unavailable on this browser; exported video-only MP4.";
        }
      } catch {
        audioWarning =
          "AAC audio encoding is unavailable on this browser; exported video-only MP4.";
      }
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio:
      mixedAudio && audioConfig
        ? {
            codec: "aac",
            numberOfChannels: 2,
            sampleRate: 48000,
          }
        : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoConfig);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyFrameInterval = Math.max(1, fps * 2);

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (options.signal?.aborted) {
        throw new DOMException("Export cancelled", "AbortError");
      }
      if (encoderError) throw encoderError;

      const entry = findPanelAtFrame(flattened, f);
      if (!entry) continue;
      const localFrame = Math.max(
        0,
        Math.min(entry.panel.durationFrames - 1, f - entry.startFrame)
      );

      renderExportFrame(canvas, project, entry, localFrame, {
        width,
        height,
        background: "paper",
        applyCamera: true,
        showSafeGuides: options.showSafeGuides,
        globalFrame: f,
        burnIn: {
          panelCode: options.burnInPanelCode,
          timecode: options.burnInTimecode,
          dialogue: options.burnInDialogue,
        },
      });

      const timestampUs = Math.round((f * 1_000_000) / fps);
      const videoFrame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      videoEncoder.encode(videoFrame, {
        keyFrame: f % keyFrameInterval === 0,
      });
      videoFrame.close();

      // Apply encoder backpressure & keep UI responsive
      while (videoEncoder.encodeQueueSize > 8) {
        await yieldFrame();
        if (options.signal?.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }
      }
      if (f % 6 === 0) {
        options.onProgress?.(
          0.05 + (f / totalFrames) * 0.8,
          `Encoding frame ${f + 1} / ${totalFrames}...`
        );
        await yieldFrame();
      }
    }

    options.onProgress?.(0.87, "Flushing video encoder...");
    await videoEncoder.flush();
    if (encoderError) throw encoderError;
  } finally {
    if (videoEncoder.state !== "closed") {
      videoEncoder.close();
    }
  }

  // Encode mixed stereo PCM into AAC if available
  let includedAudio = false;
  if (mixedAudio && audioConfig && typeof AudioEncoder !== "undefined") {
    options.onProgress?.(0.91, "Encoding mixed audio track...");
    let audioErr: Error | null = null;
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        audioErr = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure(audioConfig);

    try {
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 =
        mixedAudio.numberOfChannels > 1
          ? mixedAudio.getChannelData(1)
          : mixedAudio.getChannelData(0);
      const sampleRate = mixedAudio.sampleRate;
      const chunkFrames = 1024;

      for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
        if (options.signal?.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }
        const count = Math.min(chunkFrames, mixedAudio.length - offset);
        const planar = new Float32Array(count * 2);
        planar.set(ch0.subarray(offset, offset + count), 0);
        planar.set(ch1.subarray(offset, offset + count), count);

        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: count,
          numberOfChannels: 2,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }

      await audioEncoder.flush();
      if (audioErr) throw audioErr;
      includedAudio = true;
    } finally {
      if (audioEncoder.state !== "closed") {
        audioEncoder.close();
      }
    }
  }

  options.onProgress?.(0.97, "Finalizing MP4 container...");
  muxer.finalize();
  options.onProgress?.(1, "Done");

  return {
    bytes: new Uint8Array(target.buffer),
    width,
    height,
    fps,
    totalFrames,
    includedAudio,
    audioWarning,
  };
}
