import { useEffect, useRef, useState } from "react";
import { useBoardStore } from "../store/useBoardStore";

const STORYBOARD_SWATCHES = [
  "#1c1a17",
  "#4b5563",
  "#94a3b8",
  "#faf8f3",
  "#2563eb",
  "#dc2626",
  "#b45309",
  "#16a34a",
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [28, 26, 23];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return [h, s, v];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

interface ColorWheelProps {
  color: string;
  onChange: (hex: string) => void;
  size?: number;
}

export function ColorWheel({ color, onChange, size = 188 }: ColorWheelProps) {
  const recentColors = useBoardStore((s) => s.recentColors);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragModeRef = useRef<"hue" | "sv" | null>(null);

  const [hsv, setHsv] = useState<[number, number, number]>(() => {
    const [r, g, b] = hexToRgb(color);
    return rgbToHsv(r, g, b);
  });
  const [hexDraft, setHexDraft] = useState(color);

  // Sync external color changes (e.g. clicking a swatch or preset) without losing hue when grayscale
  useEffect(() => {
    setHexDraft(color);
    const [r, g, b] = hexToRgb(color);
    const [nh, ns, nv] = rgbToHsv(r, g, b);
    setHsv((prev) => [ns < 0.001 ? prev[0] : nh, ns, nv]);
  }, [color]);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const outerR = size * 0.48;
  const ringWidth = 18;
  const innerR = outerR - ringWidth;
  const sqHalf = Math.floor((innerR - 6) * Math.SQRT1_2);
  const sqX = cx - sqHalf;
  const sqY = cy - sqHalf;
  const sqSize = sqHalf * 2;

  // Render Hue Ring + SV Square + Handles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // 1. Hue ring rendered as 360 smooth angular wedges
    const midR = (outerR + innerR) * 0.5;
    for (let deg = 0; deg < 360; deg += 1) {
      const a1 = ((deg - 0.8) * Math.PI) / 180;
      const a2 = ((deg + 1.2) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, midR, a1, a2);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = ringWidth;
      ctx.stroke();
    }

    // Subtle crisp borders on ring
    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Inner Saturation/Value square
    const [hr, hg, hb] = hsvToRgb(hsv[0], 1, 1);
    ctx.fillStyle = rgbToHex(hr, hg, hb);
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    const whiteGrad = ctx.createLinearGradient(sqX, sqY, sqX + sqSize, sqY);
    whiteGrad.addColorStop(0, "#ffffff");
    whiteGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    const blackGrad = ctx.createLinearGradient(sqX, sqY, sqX, sqY + sqSize);
    blackGrad.addColorStop(0, "rgba(0,0,0,0)");
    blackGrad.addColorStop(1, "#000000");
    ctx.fillStyle = blackGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1;
    ctx.strokeRect(sqX + 0.5, sqY + 0.5, sqSize - 1, sqSize - 1);

    // 3. Hue ring handle
    const hueRad = (hsv[0] * Math.PI) / 180;
    const hx = cx + Math.cos(hueRad) * midR;
    const hy = cy + Math.sin(hueRad) * midR;
    ctx.beginPath();
    ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hsv[0]}, 100%, 50%)`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // 4. SV crosshair handle
    const svX = sqX + hsv[1] * sqSize;
    const svY = sqY + (1 - hsv[2]) * sqSize;
    ctx.beginPath();
    ctx.arc(svX, svY, 6, 0, Math.PI * 2);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }, [hsv, size, cx, cy, outerR, innerR, ringWidth, sqX, sqY, sqSize]);

  const applyFromPointer = (clientX: number, clientY: number, mode: "hue" | "sv") => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let nextH = hsv[0];
    let nextS = hsv[1];
    let nextV = hsv[2];

    if (mode === "hue") {
      let deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      nextH = deg;
    } else {
      nextS = Math.max(0, Math.min(1, (x - sqX) / sqSize));
      nextV = Math.max(0, Math.min(1, 1 - (y - sqY) / sqSize));
    }

    setHsv([nextH, nextS, nextV]);
    const [r, g, b] = hsvToRgb(nextH, nextS, nextV);
    const hex = rgbToHex(r, g, b);
    setHexDraft(hex);
    onChange(hex);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dist = Math.hypot(x - cx, y - cy);

    if (dist >= innerR - 2 && dist <= outerR + 4) {
      dragModeRef.current = "hue";
      e.currentTarget.setPointerCapture(e.pointerId);
      applyFromPointer(e.clientX, e.clientY, "hue");
    } else if (
      x >= sqX - 4 &&
      x <= sqX + sqSize + 4 &&
      y >= sqY - 4 &&
      y <= sqY + sqSize + 4
    ) {
      dragModeRef.current = "sv";
      e.currentTarget.setPointerCapture(e.pointerId);
      applyFromPointer(e.clientX, e.clientY, "sv");
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragModeRef.current) return;
    applyFromPointer(e.clientX, e.clientY, dragModeRef.current);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragModeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const commitHex = () => {
    const trimmed = hexDraft.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(trimmed)) {
      const hex = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
      onChange(hex.toLowerCase());
    } else {
      setHexDraft(color);
    }
  };

  return (
    <div className="color-wheel-wrap">
      <canvas
        ref={canvasRef}
        className="color-wheel-canvas"
        style={{ width: size, height: size }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      <div className="color-hex-row">
        <span
          className="color-preview-chip"
          style={{ backgroundColor: color }}
        />
        <input
          type="text"
          className="color-hex-input"
          value={hexDraft}
          onChange={(e) => setHexDraft(e.target.value)}
          onBlur={commitHex}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitHex();
          }}
        />
      </div>

      <div className="color-swatch-section">
        <span className="swatch-section-label">Storyboard</span>
        <div className="color-swatch-grid">
          {STORYBOARD_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`cw-swatch ${color.toLowerCase() === hex ? "is-active" : ""}`}
              style={{ backgroundColor: hex }}
              title={hex}
              onClick={() => onChange(hex)}
            />
          ))}
        </div>
      </div>

      {recentColors.length > 0 && (
        <div className="color-swatch-section">
          <span className="swatch-section-label">Recent</span>
          <div className="color-swatch-grid">
            {recentColors.slice(0, 8).map((hex) => (
              <button
                key={hex}
                type="button"
                className={`cw-swatch ${color.toLowerCase() === hex ? "is-active" : ""}`}
                style={{ backgroundColor: hex }}
                title={hex}
                onClick={() => onChange(hex)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
