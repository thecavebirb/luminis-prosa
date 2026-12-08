import { invoke } from "@tauri-apps/api/core";
import type { BoardProject } from "../types/board";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function createDefaultProject(title: string): Promise<BoardProject> {
  return invoke<BoardProject>("board_create_default_project", { title });
}
