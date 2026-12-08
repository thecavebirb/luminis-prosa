interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: FilePickerAcceptType[];
}

interface WritableFileStream {
  write(data: Blob | Uint8Array): Promise<void>;
  close(): Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  createWritable(): Promise<WritableFileStream>;
}

interface FileSystemDirectoryHandleLike {
  name: string;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemFileHandleLike>;
}

type WindowWithPicker = Window & {
  showSaveFilePicker?: (
    options?: SaveFilePickerOptions
  ) => Promise<FileSystemFileHandleLike>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandleLike>;
};

export interface SaveExportFileOptions {
  filename: string;
  mimeType: string;
  description: string;
  extension: string; // e.g. ".pdf", ".mp4", ".png", ".jpg", ".zip"
}

export interface SaveExportResult {
  saved: boolean;
  filename: string;
}

/**
 * Saves exported binary bytes using the native File System Access save dialog
 * when available (Chromium / Edge / Tauri WebView2), falling back to a Blob download.
 */
export async function saveExportBytes(
  bytes: Uint8Array,
  options: SaveExportFileOptions
): Promise<SaveExportResult> {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy.buffer], { type: options.mimeType });
  const win = window as WindowWithPicker;

  if (typeof win.showSaveFilePicker === "function") {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: options.filename,
        types: [
          {
            description: options.description,
            accept: { [options.mimeType]: [options.extension] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { saved: true, filename: handle.name || options.filename };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return { saved: false, filename: options.filename };
      }
      // Fall through to standard anchor download if picker is blocked by WebView policy
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = options.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { saved: true, filename: options.filename };
}

export interface SaveDirectoryFileItem {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface SaveDirectoryResult {
  saved: boolean;
  count: number;
  folderName: string;
}

/**
 * Saves multiple individual panel files directly into a user-selected folder via
 * showDirectoryPicker when supported, falling back to staggered individual downloads.
 */
export async function saveExportDirectoryFiles(
  files: SaveDirectoryFileItem[],
  onProgress?: (written: number, total: number) => void
): Promise<SaveDirectoryResult> {
  if (files.length === 0) {
    return { saved: false, count: 0, folderName: "" };
  }

  const win = window as WindowWithPicker;

  if (typeof win.showDirectoryPicker === "function") {
    try {
      const dirHandle = await win.showDirectoryPicker({ mode: "readwrite" });
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const safeCopy = new Uint8Array(file.bytes.byteLength);
        safeCopy.set(file.bytes);
        const blob = new Blob([safeCopy.buffer], { type: file.mimeType });
        const fileHandle = await dirHandle.getFileHandle(file.name, {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        onProgress?.(i + 1, files.length);
      }
      return {
        saved: true,
        count: files.length,
        folderName: dirHandle.name || "selected folder",
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return { saved: false, count: 0, folderName: "" };
      }
      // Fall through to staggered browser downloads if directory picker is blocked
    }
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const safeCopy = new Uint8Array(file.bytes.byteLength);
    safeCopy.set(file.bytes);
    const blob = new Blob([safeCopy.buffer], { type: file.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    onProgress?.(i + 1, files.length);
    if (i < files.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }

  return { saved: true, count: files.length, folderName: "Downloads" };
}
