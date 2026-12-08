import { useCallback, useEffect, useRef, useState } from "react";
import {
  LUMINIS_GITHUB_RELEASES_URL,
  checkForLuminisUpdate,
  getAutoCheckUpdatesPref,
  getSkippedVersion,
  isTauriDesktop,
  setAutoCheckUpdatesPref,
  setSkippedVersion,
  type LuminisAppId,
  type TauriDownloadEvent,
  type TauriUpdateLike,
  type UpdateInfo,
  type UpdateStatus,
} from "@luminis/ui-tokens/updater";

export interface AppUpdaterState {
  appId: LuminisAppId;
  appName: string;
  status: UpdateStatus;
  currentVersion: string;
  updateInfo: UpdateInfo | null;
  note: string | null;
  error: string | null;
  progress: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  lastCheckedAt: number | null;
  autoCheck: boolean;
  bannerVisible: boolean;
  setAutoCheck: (enabled: boolean) => void;
  checkNow: (opts?: { silent?: boolean; showBanner?: boolean }) => Promise<void>;
  installOrDownload: () => Promise<void>;
  dismissBanner: () => void;
  skipVersion: () => void;
  openReleasesPage: () => void;
}

interface UseAppUpdaterOptions {
  appId: LuminisAppId;
  appName: string;
  fallbackVersion: string;
}

async function runTauriNativeCheck(): Promise<TauriUpdateLike | null> {
  const { check } = await import("@tauri-apps/plugin-updater");
  const res = await check();
  if (!res) return null;
  return {
    version: res.version,
    currentVersion: res.currentVersion,
    date: res.date,
    body: res.body,
    downloadAndInstall: (onEvent) =>
      res.downloadAndInstall(
        onEvent
          ? (ev) => onEvent(ev as TauriDownloadEvent)
          : undefined
      ),
    close: () => res.close(),
  };
}

export function useAppUpdater({
  appId,
  appName,
  fallbackVersion,
}: UseAppUpdaterOptions): AppUpdaterState {
  const [currentVersion, setCurrentVersion] = useState(fallbackVersion);
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [autoCheck, setAutoCheckState] = useState<boolean>(() =>
    getAutoCheckUpdatesPref()
  );
  const [bannerVisible, setBannerVisible] = useState(false);

  const versionRef = useRef(fallbackVersion);
  const checkingRef = useRef(false);
  const activeNativeRef = useRef<TauriUpdateLike | null>(null);

  useEffect(() => {
    versionRef.current = currentVersion;
  }, [currentVersion]);

  // Query real packaged version when running inside Tauri desktop
  useEffect(() => {
    if (!isTauriDesktop()) return;
    let cancelled = false;
    import("@tauri-apps/api/app")
      .then((mod) => mod.getVersion())
      .then((ver) => {
        if (!cancelled && ver) {
          versionRef.current = ver;
          setCurrentVersion(ver);
        }
      })
      .catch(() => {
        // fallbackVersion remains active
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Release any cached Tauri Update resource on unmount
  useEffect(() => {
    return () => {
      void activeNativeRef.current?.close?.();
      activeNativeRef.current = null;
    };
  }, []);

  const setAutoCheck = useCallback((enabled: boolean) => {
    setAutoCheckUpdatesPref(enabled);
    setAutoCheckState(enabled);
  }, []);

  const checkNow = useCallback(
    async (opts?: { silent?: boolean; showBanner?: boolean }) => {
      const silent = opts?.silent ?? false;
      const showBanner = opts?.showBanner ?? true;
      if (checkingRef.current) return;
      checkingRef.current = true;

      if (!silent) {
        setStatus("checking");
        setError(null);
        setNote(null);
      }

      try {
        const result = await checkForLuminisUpdate({
          appId,
          currentVersion: versionRef.current,
          tauriCheck: isTauriDesktop() ? runTauriNativeCheck : undefined,
        });

        setLastCheckedAt(Date.now());
        if (result.currentVersion) {
          versionRef.current = result.currentVersion;
          setCurrentVersion(result.currentVersion);
        }

        if (result.status === "available" && result.info) {
          if (
            activeNativeRef.current &&
            activeNativeRef.current !== result.info.nativeUpdate
          ) {
            void activeNativeRef.current.close?.();
          }
          activeNativeRef.current = result.info.nativeUpdate ?? null;

          setUpdateInfo(result.info);
          setStatus("available");
          setNote(null);
          setError(null);

          const skipped = getSkippedVersion(appId);
          if (silent) {
            setBannerVisible(showBanner && skipped !== result.info.version);
          } else {
            if (skipped === result.info.version) {
              setSkippedVersion(appId, null);
            }
            setBannerVisible(showBanner);
          }
        } else {
          void activeNativeRef.current?.close?.();
          activeNativeRef.current = null;
          setUpdateInfo(null);
          setStatus("up-to-date");
          setNote(result.note ?? null);
          setError(null);
          setBannerVisible(false);
        }
      } catch (err) {
        if (silent) {
          setStatus((prev) => (prev === "checking" ? "idle" : prev));
        } else {
          setStatus("error");
          setError(
            err instanceof Error
              ? err.message
              : "Could not reach GitHub Releases."
          );
        }
      } finally {
        checkingRef.current = false;
      }
    },
    [appId]
  );

  // Silent non-blocking startup check when enabled
  useEffect(() => {
    if (!autoCheck) return;
    const timer = window.setTimeout(() => {
      void checkNow({ silent: true, showBanner: true });
    }, 3500);
    return () => window.clearTimeout(timer);
    // Run once on mount when autoCheck starts enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const installOrDownload = useCallback(async () => {
    if (!updateInfo) return;

    if (updateInfo.mode === "native" && updateInfo.nativeUpdate) {
      setStatus("downloading");
      setError(null);
      setProgress(0);
      setDownloadedBytes(0);
      setTotalBytes(null);

      let downloaded = 0;
      let contentLength: number | null = null;

      try {
        await updateInfo.nativeUpdate.downloadAndInstall((ev) => {
          if (ev.event === "Started") {
            contentLength = ev.data.contentLength ?? null;
            setTotalBytes(contentLength);
            setProgress(contentLength ? 0 : null);
          } else if (ev.event === "Progress") {
            downloaded += ev.data.chunkLength;
            setDownloadedBytes(downloaded);
            if (contentLength && contentLength > 0) {
              setProgress(
                Math.min(100, Math.round((downloaded / contentLength) * 100))
              );
            }
          } else if (ev.event === "Finished") {
            setProgress(100);
            setStatus("installing");
          }
        });

        setStatus("installing");
        activeNativeRef.current = null;
        const { relaunch } = await import("@tauri-apps/plugin-process");
        await relaunch();
      } catch (err) {
        setStatus("error");
        setError(
          err instanceof Error
            ? err.message
            : "Update download or installation failed."
        );
      }
      return;
    }

    // Fallback for unsigned dev builds or browser preview: open GitHub Release page
    window.open(
      updateInfo.releaseUrl || LUMINIS_GITHUB_RELEASES_URL,
      "_blank",
      "noopener,noreferrer"
    );
  }, [updateInfo]);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
  }, []);

  const skipVersion = useCallback(() => {
    if (updateInfo) {
      setSkippedVersion(appId, updateInfo.version);
    }
    setBannerVisible(false);
  }, [appId, updateInfo]);

  const openReleasesPage = useCallback(() => {
    window.open(
      updateInfo?.releaseUrl || LUMINIS_GITHUB_RELEASES_URL,
      "_blank",
      "noopener,noreferrer"
    );
  }, [updateInfo]);

  return {
    appId,
    appName,
    status,
    currentVersion,
    updateInfo,
    note,
    error,
    progress,
    downloadedBytes,
    totalBytes,
    lastCheckedAt,
    autoCheck,
    bannerVisible,
    setAutoCheck,
    checkNow,
    installOrDownload,
    dismissBanner,
    skipVersion,
    openReleasesPage,
  };
}
