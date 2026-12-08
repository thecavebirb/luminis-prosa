import { evaluatePanelCamera, getCameraFrameGeometry } from "../canvas/cameraEngine";
import { renderPanelLayers } from "../canvas/strokeEngine";
import { formatTimecode } from "../store/useBoardStore";
import type { BoardProject, CameraPose, FlattenedPanel } from "../types/board";

export type FrameBackground = "paper" | "white" | "black" | "transparent";

export interface FrameBurnInOptions {
  panelCode?: boolean;
  timecode?: boolean;
  dialogue?: boolean;
}

export interface RenderExportFrameOptions {
  width: number;
  height: number;
  background: FrameBackground;
  applyCamera: boolean;
  showCameraOverlay?: boolean;
  showSafeGuides?: boolean;
  showRuleOfThirds?: boolean;
  globalFrame?: number;
  burnIn?: FrameBurnInOptions;
}

const BG_HEX: Record<Exclude<FrameBackground, "transparent">, string> = {
  paper: "#faf8f3",
  white: "#ffffff",
  black: "#0e0f12",
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders any storyboard panel at `localFrame` into `canvas` with optional camera framing,
 * start-to-end camera overlay boxes (Toon Boom PDF convention), guides, and broadcast burn-ins.
 */
export function renderExportFrame(
  canvas: HTMLCanvasElement,
  project: BoardProject,
  entry: FlattenedPanel,
  localFrame: number,
  options: RenderExportFrameOptions
): void {
  const { width, height } = options;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const artW = project.resolution.width;
  const artH = project.resolution.height;
  const scaleX = width / artW;
  const scaleY = height / artH;

  ctx.clearRect(0, 0, width, height);

  if (options.background !== "transparent") {
    ctx.fillStyle = BG_HEX[options.background];
    ctx.fillRect(0, 0, width, height);
  }

  const cam = evaluatePanelCamera(entry.panel, localFrame);

  // 1. Render panel vector artwork (optionally transformed into animated Camera View)
  ctx.save();
  ctx.scale(scaleX, scaleY);

  if (options.applyCamera) {
    ctx.translate(artW * 0.5, artH * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.rotate((-cam.rotationDeg * Math.PI) / 180);
    ctx.translate(-(artW * 0.5 + cam.x), -(artH * 0.5 + cam.y));
  }

  renderPanelLayers(ctx, entry.panel, artW, artH);
  ctx.restore();

  // 2. Stage Camera Frame Overlay (Start -> End boxes + directional motion arrow)
  if (
    options.showCameraOverlay &&
    !options.applyCamera &&
    entry.panel.cameraKeyframes.length > 0
  ) {
    const kfs = [...entry.panel.cameraKeyframes].sort(
      (a, b) => a.frame - b.frame
    );
    const invS = 1 / Math.min(scaleX, scaleY);

    ctx.save();
    ctx.scale(scaleX, scaleY);

    const drawCameraRect = (
      pose: CameraPose,
      strokeColor: string,
      label: string,
      dashed: boolean
    ) => {
      const g = getCameraFrameGeometry(pose, artW, artH);
      ctx.save();
      ctx.translate(g.cx, g.cy);
      ctx.rotate(g.rad);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(2, 2.2 * invS);
      if (dashed) {
        ctx.setLineDash([8 * invS, 5 * invS]);
      }
      ctx.strokeRect(-g.w * 0.5, -g.h * 0.5, g.w, g.h);
      ctx.setLineDash([]);

      const fontSize = Math.max(12, Math.round(13 * invS));
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const padX = 6 * invS;
      const padY = 4 * invS;
      const textW = ctx.measureText(label).width;
      const lx = -g.w * 0.5 + 8 * invS;
      const ly = -g.h * 0.5 + 8 * invS;
      ctx.fillStyle = "rgba(15, 16, 20, 0.78)";
      drawRoundedRectPath(
        ctx,
        lx,
        ly,
        textW + padX * 2,
        fontSize + padY * 2,
        4 * invS
      );
      ctx.fill();
      ctx.fillStyle = strokeColor;
      ctx.textBaseline = "top";
      ctx.fillText(label, lx + padX, ly + padY);
      ctx.restore();
    };

    if (kfs.length >= 2) {
      const startKf = kfs[0];
      const endKf = kfs[kfs.length - 1];

      // Path line + directional arrow from start center to end center
      const sx = artW * 0.5 + startKf.x;
      const sy = artH * 0.5 + startKf.y;
      const ex = artW * 0.5 + endKf.x;
      const ey = artH * 0.5 + endKf.y;

      ctx.save();
      ctx.strokeStyle = "#f59e0b";
      ctx.fillStyle = "#f59e0b";
      ctx.lineWidth = Math.max(2, 2.4 * invS);
      ctx.setLineDash([8 * invS, 5 * invS]);
      ctx.beginPath();
      kfs.forEach((k, idx) => {
        const kx = artW * 0.5 + k.x;
        const ky = artH * 0.5 + k.y;
        if (idx === 0) ctx.moveTo(kx, ky);
        else ctx.lineTo(kx, ky);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      const dist = Math.hypot(ex - sx, ey - sy);
      if (dist > 14 * invS) {
        const angle = Math.atan2(ey - sy, ex - sx);
        const head = 12 * invS;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(
          ex - head * Math.cos(angle - Math.PI / 6),
          ey - head * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
          ex - head * Math.cos(angle + Math.PI / 6),
          ey - head * Math.sin(angle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      drawCameraRect(startKf, "#16a34a", "START", false);
      drawCameraRect(endKf, "#dc2626", "END", true);
    } else {
      drawCameraRect(kfs[0], "#d97706", "CAM", false);
    }

    ctx.restore();
  }

  // 3. Optional Safe Frame Guides & Rule of Thirds
  if (options.showRuleOfThirds) {
    ctx.save();
    ctx.strokeStyle =
      options.background === "black"
        ? "rgba(255, 255, 255, 0.18)"
        : "rgba(28, 26, 23, 0.15)";
    ctx.lineWidth = Math.max(1, width / 1280);
    ctx.beginPath();
    ctx.moveTo(width / 3, 0);
    ctx.lineTo(width / 3, height);
    ctx.moveTo((width * 2) / 3, 0);
    ctx.lineTo((width * 2) / 3, height);
    ctx.moveTo(0, height / 3);
    ctx.lineTo(width, height / 3);
    ctx.moveTo(0, (height * 2) / 3);
    ctx.lineTo(width, (height * 2) / 3);
    ctx.stroke();
    ctx.restore();
  }

  if (options.showSafeGuides) {
    ctx.save();
    const lw = Math.max(1, width / 1280);
    ctx.lineWidth = lw;
    ctx.setLineDash([6 * lw, 6 * lw]);
    const isDark = options.background === "black";

    // Action safe (93%)
    const ax = width * 0.035;
    const ay = height * 0.035;
    ctx.strokeStyle = isDark
      ? "rgba(255, 255, 255, 0.24)"
      : "rgba(28, 26, 23, 0.2)";
    ctx.strokeRect(ax, ay, width - ax * 2, height - ay * 2);

    // Title safe (90%)
    const tx = width * 0.05;
    const ty = height * 0.05;
    ctx.strokeStyle = isDark
      ? "rgba(255, 255, 255, 0.18)"
      : "rgba(28, 26, 23, 0.14)";
    ctx.strokeRect(tx, ty, width - tx * 2, height - ty * 2);
    ctx.restore();
  }

  // 4. Optional Broadcast Burn-In Overlays (Panel Code, Timecode, Dialogue Subtitles)
  const burnIn = options.burnIn;
  if (burnIn) {
    const unit = Math.max(11, Math.round(height * 0.022));
    const margin = Math.round(height * 0.028);
    ctx.save();
    ctx.font = `600 ${unit}px "SF Mono", "Cascadia Mono", Consolas, monospace`;
    ctx.textBaseline = "middle";

    if (burnIn.panelCode) {
      const label = `SC ${entry.sceneNumber} · P${entry.panel.name} (#${entry.index + 1})`;
      const tw = ctx.measureText(label).width;
      const pillH = Math.round(unit * 1.75);
      const pillW = tw + unit * 1.3;
      ctx.fillStyle = "rgba(15, 16, 20, 0.72)";
      drawRoundedRectPath(ctx, margin, margin, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#f4f2ec";
      ctx.fillText(label, margin + unit * 0.65, margin + pillH * 0.5 + 0.5);
    }

    if (burnIn.timecode) {
      const frameNum = options.globalFrame ?? entry.startFrame + localFrame;
      const tc = `${formatTimecode(frameNum, project.fps)}  f${String(frameNum).padStart(4, "0")}`;
      const tw = ctx.measureText(tc).width;
      const pillH = Math.round(unit * 1.75);
      const pillW = tw + unit * 1.3;
      const px = width - margin - pillW;
      ctx.fillStyle = "rgba(15, 16, 20, 0.72)";
      drawRoundedRectPath(ctx, px, margin, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#f4f2ec";
      ctx.fillText(tc, px + unit * 0.65, margin + pillH * 0.5 + 0.5);
    }

    if (burnIn.dialogue && entry.panel.dialogue.trim()) {
      const subFont = Math.max(13, Math.round(height * 0.029));
      ctx.font = `600 ${subFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const maxTextW = width * 0.78;
      const lines = wrapCanvasText(ctx, entry.panel.dialogue.trim(), maxTextW).slice(0, 3);
      if (lines.length > 0) {
        const lineH = Math.round(subFont * 1.34);
        const padX = Math.round(subFont * 0.9);
        const padY = Math.round(subFont * 0.48);
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const boxW = Math.min(width - margin * 2, widest + padX * 2);
        const boxH = lines.length * lineH + padY * 2;
        const bx = (width - boxW) * 0.5;
        const by = height - margin - boxH;

        ctx.fillStyle = "rgba(12, 13, 17, 0.78)";
        drawRoundedRectPath(ctx, bx, by, boxW, boxH, Math.round(subFont * 0.42));
        ctx.fill();
        ctx.fillStyle = "#faf8f3";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        lines.forEach((line, idx) => {
          ctx.fillText(line, width * 0.5, by + padY + idx * lineH);
        });
      }
    }

    ctx.restore();
  }
}

export async function canvasToBytes(
  canvas: HTMLCanvasElement,
  mime: "image/png" | "image/jpeg",
  quality = 0.92
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), mime, quality)
  );
  if (!blob) {
    throw new Error(`Failed to encode canvas image as ${mime}`);
  }
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export function sanitizeFilename(name: string, fallback = "storyboard"): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}
