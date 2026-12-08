import { memo, useEffect, useRef } from "react";
import { subscribeImageCache } from "../canvas/imageCache";
import { renderPanelThumbnail } from "../canvas/strokeEngine";
import type { Panel } from "../types/board";

interface PanelClipThumbnailProps {
  panel: Panel;
  projectWidth: number;
  projectHeight: number;
}

export const PanelClipThumbnail = memo(
  function PanelClipThumbnail({
    panel,
    projectWidth,
    projectHeight,
  }: PanelClipThumbnailProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        renderPanelThumbnail(canvas, panel, projectWidth, projectHeight);
      };
      draw();
      return subscribeImageCache(draw);
    }, [panel.layers, projectWidth, projectHeight]);

    return (
      <canvas
        ref={canvasRef}
        width={128}
        height={72}
        className="clip-thumb-canvas"
      />
    );
  },
  (prev, next) =>
    prev.panel.layers === next.panel.layers &&
    prev.projectWidth === next.projectWidth &&
    prev.projectHeight === next.projectHeight
);
