export const LUMINIS_GITHUB_REPO = "thecavebirb/luminis-suite";
export const LUMINIS_GITHUB_RELEASES_URL = `https://github.com/${LUMINIS_GITHUB_REPO}/releases`;
export const LUMINIS_GITHUB_RELEASES_API = `https://api.github.com/repos/${LUMINIS_GITHUB_REPO}/releases?per_page=30`;
export const LUMINIS_MANIFEST_BRANCH = "updater-manifests";

const AUTO_CHECK_KEY = "luminis.updater.autoCheck.v1";

export type LuminisAppId = "prosa" | "board";

export function getAppTagPrefix(appId: LuminisAppId): string {
  return `${appId}-v`;
}

export function getAppManifestUrl(appId: LuminisAppId): string {
  return `https://raw.githubusercontent.com/${LUMINIS_GITHUB_REPO}/${LUMINIS_MANIFEST_BRANCH}/latest-${appId}.json`;
}

export type TauriDownloadEvent =
  | {
      event: "Started";
      data: {
        contentLength?: number;
      };
    }
  | {
      event: "Progress";
      data: {
        chunkLength: number;
      };
    }
  | {
      event: "Finished";
    };

export interface TauriUpdateLike {
  version: string;
  currentVersion: string;
  date?: string;
  body?: string;
  downloadAndInstall: (
    onEvent?: (event: TauriDownloadEvent) => void
  ) => Promise<void>;
  close?: () => Promise<void>;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export type UpdateStatus =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "installing"
  | "error";

export interface UpdateInfo {
  version: string;
  currentVersion: string;
  date?: string;
  notes: string;
  releaseUrl: string;
  mode: "native" | "github";
  nativeUpdate?: TauriUpdateLike;
}

export interface UpdateCheckResult {
  status: "up-to-date" | "available";
  currentVersion: string;
  info?: UpdateInfo;
  note?: string;
}

export function isTauriDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function getAutoCheckUpdatesPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(AUTO_CHECK_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function setAutoCheckUpdatesPref(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTO_CHECK_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function getSkippedVersion(appId: LuminisAppId): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`luminis.updater.skipped.${appId}`);
  } catch {
    return null;
  }
}

export function setSkippedVersion(appId: LuminisAppId, version: string | null): void {
  if (typeof window === "undefined") return;
  const key = `luminis.updater.skipped.${appId}`;
  try {
    if (!version) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, version);
  } catch {
    // ignore storage errors
  }
}

function normalizeVersion(raw: string): string {
  return raw
    .trim()
    .replace(/^(prosa|board)-v?/i, "")
    .replace(/^[vV]/, "");
}

/**
 * Compares two semver strings (returns > 0 if a > b, < 0 if a < b, 0 if equal).
 */
export function compareSemver(a: string, b: string): number {
  const [aMain, aPre] = normalizeVersion(a).split("-");
  const [bMain, bPre] = normalizeVersion(b).split("-");
  const aParts = aMain.split(".").map((n) => parseInt(n, 10) || 0);
  const bParts = bMain.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(aParts.length, bParts.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (aParts[i] ?? 0) - (bParts[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (aPre && !bPre) return -1;
  if (!aPre && bPre) return 1;
  if (aPre && bPre) return aPre.localeCompare(bPre);
  return 0;
}

interface GitHubReleaseRecord {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
}

function pickLatestReleaseForApp(
  releases: GitHubReleaseRecord[],
  appId: LuminisAppId
): { release: GitHubReleaseRecord; version: string } | null {
  const published = releases.filter((r) => !r.draft && !r.prerelease);
  const prefixRe = new RegExp(`^${appId}-v?\\d`, "i");

  let matching = published.filter((r) => prefixRe.test((r.tag_name || "").trim()));

  // Backward compatibility: allow legacy plain v* tags for Prosa if no prosa-v* tag exists yet
  if (matching.length === 0 && appId === "prosa") {
    matching = published.filter((r) => /^v\d/i.test((r.tag_name || "").trim()));
  }

  let best: { release: GitHubReleaseRecord; version: string } | null = null;
  for (const rel of matching) {
    const ver = normalizeVersion(rel.tag_name || rel.name || "");
    if (!ver) continue;
    if (!best || compareSemver(ver, best.version) > 0) {
      best = { release: rel, version: ver };
    }
  }
  return best;
}

export interface CheckForUpdateOptions {
  appId: LuminisAppId;
  currentVersion: string;
  tauriCheck?: () => Promise<TauriUpdateLike | null>;
}

/**
 * Checks for a newer independent release for the given app (`prosa` or `board`).
 * Uses Tauri's signed native updater (pointing at `updater-manifests/latest-<app>.json`)
 * when active, falling back cleanly to tag-filtered GitHub Releases API checks in browser
 * or unsigned dev builds.
 */
export async function checkForLuminisUpdate(
  options: CheckForUpdateOptions
): Promise<UpdateCheckResult> {
  const { appId, currentVersion, tauriCheck } = options;
  const appLabel = appId === "prosa" ? "Luminis Prosa" : "Luminis Board";
  const tagPrefix = getAppTagPrefix(appId);

  // 1. Try native signed Tauri v2 updater first when running in packaged desktop Tauri
  if (isTauriDesktop() && tauriCheck) {
    try {
      const update = await tauriCheck();
      if (update) {
        const ver = normalizeVersion(update.version);
        return {
          status: "available",
          currentVersion: update.currentVersion || currentVersion,
          info: {
            version: ver,
            currentVersion: update.currentVersion || currentVersion,
            date: update.date,
            notes:
              update.body?.trim() ||
              `A new ${appLabel} update (v${ver}) is ready to install.`,
            releaseUrl: `${LUMINIS_GITHUB_RELEASES_URL}/tag/${tagPrefix}${ver}`,
            mode: "native",
            nativeUpdate: update,
          },
        };
      }
      return {
        status: "up-to-date",
        currentVersion,
        note: `Verified against signed ${appLabel} manifest.`,
      };
    } catch {
      // Fall through to GitHub Releases API (e.g. unsigned dev build without pubkey)
    }
  }

  // 2. Tag-filtered GitHub Releases API check (independent per app)
  const resp = await fetch(LUMINIS_GITHUB_RELEASES_API, {
    headers: {
      Accept: "application/vnd.github+json",
    },
  });

  if (resp.status === 404) {
    return {
      status: "up-to-date",
      currentVersion,
      note: `No published ${appLabel} GitHub Releases yet.`,
    };
  }

  if (!resp.ok) {
    throw new Error(`GitHub Release check failed (HTTP ${resp.status}).`);
  }

  const releases = (await resp.json()) as GitHubReleaseRecord[];
  const latest = Array.isArray(releases)
    ? pickLatestReleaseForApp(releases, appId)
    : null;

  if (!latest) {
    return {
      status: "up-to-date",
      currentVersion,
      note: `No published ${appLabel} release tags (${tagPrefix}*) yet.`,
    };
  }

  if (compareSemver(latest.version, currentVersion) > 0) {
    return {
      status: "available",
      currentVersion,
      info: {
        version: latest.version,
        currentVersion,
        date: latest.release.published_at,
        notes:
          latest.release.body?.trim() ||
          `${appLabel} v${latest.version} is available on GitHub.`,
        releaseUrl: latest.release.html_url || LUMINIS_GITHUB_RELEASES_URL,
        mode: "github",
      },
    };
  }

  return {
    status: "up-to-date",
    currentVersion,
    note: `Latest ${appLabel} release is ${latest.release.tag_name || `v${latest.version}`}.`,
  };
}
