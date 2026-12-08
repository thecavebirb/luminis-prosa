import type {
  CameraEasing,
  CameraKeyframe,
  CameraPose,
  Panel,
} from "../types/board";

export const DEFAULT_CAMERA_POSE: CameraPose = {
  x: 0,
  y: 0,
  zoom: 1,
  rotationDeg: 0,
};

function applyEasing(t: number, easing: CameraEasing): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case "linear":
      return clamped;
    case "easeIn":
      return clamped * clamped * clamped;
    case "easeOut":
      return 1 - Math.pow(1 - clamped, 3);
    case "easeInOut":
      return clamped < 0.5
        ? 4 * clamped * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    case "hold":
      return clamped >= 1 ? 1 : 0;
  }
}

/**
 * Evaluates the interpolated camera pose at a given local frame within a panel.
 */
export function evaluatePanelCamera(
  panel: Panel | null | undefined,
  localFrame: number
): CameraPose {
  if (!panel || panel.cameraKeyframes.length === 0) {
    return DEFAULT_CAMERA_POSE;
  }

  const kfs = [...panel.cameraKeyframes].sort((a, b) => a.frame - b.frame);
  if (kfs.length === 1 || localFrame <= kfs[0].frame) {
    const k = kfs[0];
    return { x: k.x, y: k.y, zoom: k.zoom, rotationDeg: k.rotationDeg };
  }

  const last = kfs[kfs.length - 1];
  if (localFrame >= last.frame) {
    return {
      x: last.x,
      y: last.y,
      zoom: last.zoom,
      rotationDeg: last.rotationDeg,
    };
  }

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (localFrame >= a.frame && localFrame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const rawT = (localFrame - a.frame) / span;
      const t = applyEasing(rawT, a.easing);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        zoom: a.zoom + (b.zoom - a.zoom) * t,
        rotationDeg: a.rotationDeg + (b.rotationDeg - a.rotationDeg) * t,
      };
    }
  }

  return DEFAULT_CAMERA_POSE;
}

export function findExactKeyframe(
  panel: Panel | null | undefined,
  localFrame: number
): CameraKeyframe | null {
  if (!panel) return null;
  const f = Math.round(localFrame);
  return panel.cameraKeyframes.find((k) => k.frame === f) ?? null;
}

/**
 * Computes the camera frame's half-width, half-height, and center in artboard coordinates.
 * zoom = 1.0 covers the full artboard; zoom = 2.0 covers half width & half height (zoomed in 200%).
 */
export function getCameraFrameGeometry(
  pose: CameraPose,
  artW: number,
  artH: number
) {
  const safeZoom = Math.max(0.25, pose.zoom);
  const w = artW / safeZoom;
  const h = artH / safeZoom;
  const cx = artW * 0.5 + pose.x;
  const cy = artH * 0.5 + pose.y;
  return { cx, cy, w, h, rad: (pose.rotationDeg * Math.PI) / 180 };
}

/**
 * Transforms an artboard point into the camera frame's local centered coordinate system.
 */
export function pointToCameraLocal(
  px: number,
  py: number,
  pose: CameraPose,
  artW: number,
  artH: number
) {
  const { cx, cy, rad } = getCameraFrameGeometry(pose, artW, artH);
  const dx = px - cx;
  const dy = py - cy;
  const cos = Math.cos(-rad);
  const sin = Math.sin(-rad);
  return {
    lx: dx * cos - dy * sin,
    ly: dx * sin + dy * cos,
  };
}
