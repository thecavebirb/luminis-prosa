import { getCachedImage } from "../canvas/imageCache";
import type { ImageStrokeMeta } from "../types/board";

/**
 * Decodes an image File (from file picker or canvas drag-and-drop) into a self-contained
 * data URL + natural pixel dimensions so it renders synchronously and persists in OTIO folders.
 */
export async function loadImageFileToMeta(
  file: File
): Promise<ImageStrokeMeta> {
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const dims = await new Promise<{ width: number; height: number }>(
    (resolve, reject) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          width: Math.max(1, img.naturalWidth),
          height: Math.max(1, img.naturalHeight),
        });
      img.onerror = () => reject(new Error("Unsupported or unreadable image."));
      img.src = src;
    }
  );

  // Prime cache so immediate render draws the image on frame 1
  getCachedImage(src);

  return {
    src,
    naturalWidth: dims.width,
    naturalHeight: dims.height,
    name: file.name,
  };
}

/**
 * Opens a native image file picker (PNG, JPG, WebP, GIF) and returns decoded image metadata.
 */
export function pickImageForCanvas(): Promise<ImageStrokeMeta | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp,image/gif";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const meta = await loadImageFileToMeta(file);
        resolve(meta);
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}
