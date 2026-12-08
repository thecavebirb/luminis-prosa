import { ArrowUpCircle, Download, ExternalLink, Loader2, X } from "lucide-react";
import { formatBytes } from "@luminis/ui-tokens/updater";
import type { AppUpdaterState } from "../hooks/useAppUpdater";

interface UpdateBannerProps {
  updater: AppUpdaterState;
  onOpenDetails: () => void;
}

export function UpdateBanner({ updater, onOpenDetails }: UpdateBannerProps) {
  const { updateInfo, status, progress, downloadedBytes, totalBytes, bannerVisible } =
    updater;

  const show =
    bannerVisible &&
    updateInfo &&
    (status === "available" || status === "downloading" || status === "installing");

  if (!show || !updateInfo) return null;

  const isBusy = status === "downloading" || status === "installing";
  const isNative = updateInfo.mode === "native";

  return (
    <aside
      className="update-banner"
      role="status"
      aria-live="polite"
      aria-label="Update available"
    >
      <div className="update-banner-head">
        <div className="update-banner-title">
          <ArrowUpCircle size={15} className="update-banner-icon" />
          <span>
            {updater.appName} <strong>v{updateInfo.version}</strong> is available
          </span>
        </div>
        {!isBusy && (
          <button
            type="button"
            className="update-banner-close"
            onClick={updater.dismissBanner}
            aria-label="Dismiss update notification"
            title="Dismiss"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="update-banner-sub">
        Current v{updater.currentVersion} ·{" "}
        {isNative ? "Signed GitHub Release" : "GitHub Release"}
      </div>

      {isBusy && (
        <div className="update-progress-wrap">
          <div className="update-progress-track">
            <div
              className={`update-progress-fill ${progress === null ? "is-indeterminate" : ""}`}
              style={progress !== null ? { width: `${progress}%` } : undefined}
            />
          </div>
          <div className="update-progress-meta">
            <span>
              {status === "installing"
                ? "Installing update & restarting..."
                : progress !== null
                  ? `Downloading... ${progress}%`
                  : "Downloading update..."}
            </span>
            {totalBytes ? (
              <span>
                {formatBytes(downloadedBytes)} / {formatBytes(totalBytes)}
              </span>
            ) : null}
          </div>
        </div>
      )}

      <div className="update-banner-actions">
        <button
          type="button"
          className="update-btn-primary"
          disabled={isBusy}
          onClick={() => void updater.installOrDownload()}
        >
          {isBusy ? (
            <Loader2 size={13} className="update-spin" />
          ) : isNative ? (
            <Download size={13} />
          ) : (
            <ExternalLink size={13} />
          )}
          <span>
            {status === "installing"
              ? "Restarting..."
              : status === "downloading"
                ? "Downloading..."
                : isNative
                  ? "Install & Restart"
                  : "Download Release"}
          </span>
        </button>

        {!isBusy && (
          <>
            <button
              type="button"
              className="update-btn-ghost"
              onClick={onOpenDetails}
            >
              Details
            </button>
            <button
              type="button"
              className="update-btn-ghost"
              onClick={updater.skipVersion}
            >
              Skip
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
