import { invoke } from "@tauri-apps/api/core";
import {
  open as dialogOpen,
  save as dialogSave,
} from "@tauri-apps/plugin-dialog";
import type { BoardProject } from "../types/board";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function createDefaultProject(title: string): Promise<BoardProject> {
  return invoke<BoardProject>("board_create_default_project", { title });
}

export function extractErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function isNativeNotFoundError(err: unknown): boolean {
  return extractErrorMessage(err).startsWith("NOT_FOUND:");
}

export async function pickOpenBoardFilePath(): Promise<string | null> {
  const selected = await dialogOpen({
    title: "Open Luminis Board Project",
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Luminis Board Project",
        extensions: ["lboard", "json"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickSaveBoardFilePath(
  defaultPath: string
): Promise<string | null> {
  const selected = await dialogSave({
    title: "Save Luminis Board Project",
    defaultPath,
    filters: [
      {
        name: "Luminis Board Project",
        extensions: ["lboard"],
      },
    ],
  });
  if (typeof selected !== "string" || !selected.trim()) return null;
  return selected.toLowerCase().endsWith(".lboard")
    ? selected
    : `${selected}.lboard`;
}

export async function pickBoardDirectoryPath(
  title = "Select Luminis Board Folder"
): Promise<string | null> {
  const selected = await dialogOpen({
    title,
    multiple: false,
    directory: true,
  });
  return typeof selected === "string" ? selected : null;
}

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) return new Uint8Array(raw as number[]);
  return new Uint8Array(0);
}

export async function readNativeFileBytes(
  path: string,
  relPath?: string
): Promise<Uint8Array> {
  const raw = await invoke<ArrayBuffer>("board_read_file_bytes", {
    path,
    relPath: relPath ?? null,
  });
  return toUint8Array(raw);
}

export async function readNativeOptionalFileBytes(
  path: string,
  relPath: string
): Promise<Uint8Array | null> {
  try {
    return await readNativeFileBytes(path, relPath);
  } catch (err) {
    if (isNativeNotFoundError(err)) return null;
    throw err;
  }
}

export async function writeNativeFileBytes(
  path: string,
  bytes: Uint8Array,
  relPath?: string
): Promise<void> {
  const payload =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? bytes
      : bytes.slice();
  const headers: Record<string, string> = {
    "x-file-path": encodeURIComponent(path),
  };
  if (relPath) {
    headers["x-rel-path"] = encodeURIComponent(relPath);
  }
  await invoke<void>("board_write_file_bytes", payload, { headers });
}

export async function resolveNativeProjectDir(path: string): Promise<string> {
  return invoke<string>("board_resolve_project_dir", { path });
}

export async function prepareNativeSaveDir(
  path: string,
  folderName: string
): Promise<string> {
  return invoke<string>("board_prepare_save_dir", { path, folderName });
}
