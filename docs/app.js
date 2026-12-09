(() => {
  const REPO = "thecavebirb/luminis-suite";
  const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
  const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
  const CACHE_KEY = "luminis.site.releases.v1";
  const CACHE_TTL_MS = 5 * 60 * 1000;

  const root = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-label");

  const applyTheme = (theme) => {
    root.setAttribute("data-theme", theme);
    if (themeLabel) {
      themeLabel.textContent = theme === "dark" ? "Dark" : "Light";
    }
    try {
      localStorage.setItem("luminis-site-theme", theme);
    } catch {
      // Ignore storage restrictions
    }
  };

  let initialTheme = "light";
  try {
    const saved = localStorage.getItem("luminis-site-theme");
    if (saved === "dark" || saved === "light") {
      initialTheme = saved;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      initialTheme = "dark";
    }
  } catch {
    // Ignore storage restrictions
  }
  applyTheme(initialTheme);

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  const swapImage = (img, nextSrc, nextAlt) => {
    if (!img || !nextSrc) return;
    if (img.getAttribute("src") === nextSrc) return;
    img.classList.add("img-switching");
    window.setTimeout(() => {
      img.src = nextSrc;
      img.alt = nextAlt || "";
      img.classList.remove("img-switching");
    }, 120);
  };

  // Hero stage switcher
  const heroTabs = document.querySelectorAll("[data-hero-tab]");
  const heroImg = document.getElementById("hero-stage-img");
  const heroFormat = document.getElementById("hero-stage-format");
  const heroStatus = document.getElementById("hero-stage-status");

  heroTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      heroTabs.forEach((t) => t.setAttribute("aria-selected", "false"));
      tab.setAttribute("aria-selected", "true");
      swapImage(heroImg, tab.getAttribute("data-img"), tab.getAttribute("data-alt"));
      if (heroFormat) {
        heroFormat.textContent = tab.getAttribute("data-format") || "";
      }
      if (heroStatus) {
        heroStatus.textContent = tab.getAttribute("data-status") || "";
      }
    });
  });

  // Screenshot switchers for Prosa & Board sections
  const bindSwitcher = (groupName, imgId, captionId, tagId) => {
    const tabs = document.querySelectorAll(`[data-group="${groupName}"]`);
    const img = document.getElementById(imgId);
    const caption = document.getElementById(captionId);
    const tag = document.getElementById(tagId);

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => t.setAttribute("aria-selected", "false"));
        tab.setAttribute("aria-selected", "true");
        swapImage(img, tab.getAttribute("data-img"), tab.getAttribute("data-alt"));
        if (caption) {
          caption.textContent = tab.getAttribute("data-caption") || "";
        }
        if (tag) {
          tag.textContent = tab.getAttribute("data-tag") || "";
        }
      });
    });
  };

  // Cursor-tracking light catch on beveled pill buttons
  document.querySelectorAll(".btn, .theme-toggle").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });
  });

  // Scroll-reveal spring entrances
  const revealTargets = document.querySelectorAll(".section .app-header, .section .showcase-grid, .section .table-wrap, .section .faq-item");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
    revealTargets.forEach((el, idx) => {
      el.classList.add("reveal");
      el.style.transitionDelay = `${(idx % 4) * 45}ms`;
      io.observe(el);
    });
  }

  bindSwitcher("prosa", "prosa-shot", "prosa-caption", "prosa-tag");
  bindSwitcher("board", "board-shot", "board-caption", "board-tag");

  // OS detection & GitHub latest release resolver
  const detectOS = () => {
    const platform = (
      (navigator.userAgentData && navigator.userAgentData.platform) ||
      navigator.platform ||
      navigator.userAgent ||
      ""
    ).toLowerCase();

    if (platform.includes("mac")) return "macos";
    if (platform.includes("win")) return "windows";
    if (platform.includes("linux") || platform.includes("x11")) return "linux";
    return "windows";
  };

  const OS_LABELS = {
    windows: "Windows",
    macos: "macOS",
    linux: "Linux",
  };

  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const pickInstallerAsset = (assets, os) => {
    if (!Array.isArray(assets)) return null;
    const valid = assets.filter((a) => {
      const name = (a.name || "").toLowerCase();
      return (
        name &&
        !name.endsWith(".sig") &&
        !name.endsWith(".json") &&
        !name.endsWith(".tar.gz") &&
        !name.endsWith(".nsis.zip")
      );
    });

    if (os === "windows") {
      return (
        valid.find((a) => a.name.toLowerCase().endsWith(".exe")) ||
        valid.find((a) => a.name.toLowerCase().endsWith(".msi")) ||
        null
      );
    }
    if (os === "macos") {
      return valid.find((a) => a.name.toLowerCase().endsWith(".dmg")) || null;
    }
    if (os === "linux") {
      return (
        valid.find((a) => a.name.toLowerCase().endsWith(".appimage")) ||
        valid.find((a) => a.name.toLowerCase().endsWith(".deb")) ||
        null
      );
    }
    return null;
  };

  const fetchReleases = async () => {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.data)) {
          return cached.data;
        }
      }
    } catch {
      // Ignore cache read errors
    }

    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const data = await res.json();
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
    } catch {
      // Ignore cache write errors
    }
    return data;
  };

  const applyDownloadLinks = async () => {
    const userOS = detectOS();
    const osLabel = OS_LABELS[userOS] || "Desktop";

    // Keep clean "Download <app name>" label on each button
    document.querySelectorAll("[data-download-app]").forEach((btn) => {
      const appName = btn.getAttribute("data-app-name") || "App";
      const labelEl = btn.querySelector("[data-download-label]");
      if (labelEl) {
        labelEl.textContent = `Download ${appName}`;
      }
    });

    let releases;
    try {
      releases = await fetchReleases();
    } catch {
      return;
    }

    if (!Array.isArray(releases)) return;

    ["prosa", "board"].forEach((appId) => {
      const prefix = `${appId}-v`;
      const release = releases.find(
        (r) => !r.draft && !r.prerelease && typeof r.tag_name === "string" && r.tag_name.startsWith(prefix)
      );
      if (!release) return;

      const version = release.tag_name.slice(prefix.length);
      const winAsset = pickInstallerAsset(release.assets, "windows");
      const macAsset = pickInstallerAsset(release.assets, "macos");
      const linuxAsset = pickInstallerAsset(release.assets, "linux");
      const primaryAsset = pickInstallerAsset(release.assets, userOS);

      document.querySelectorAll(`[data-download-app="${appId}"]`).forEach((btn) => {
        const appName = btn.getAttribute("data-app-name") || appId;
        const labelEl = btn.querySelector("[data-download-label]");
        if (labelEl) {
          labelEl.textContent = `Download ${appName}`;
        }
        if (primaryAsset && primaryAsset.browser_download_url) {
          btn.setAttribute("href", primaryAsset.browser_download_url);
          btn.setAttribute("download", primaryAsset.name || "");
        } else {
          btn.setAttribute("href", release.html_url || RELEASES_PAGE);
        }
      });

      document.querySelectorAll(`[data-release-meta="${appId}"]`).forEach((el) => {
        const size = primaryAsset ? formatBytes(primaryAsset.size) : "";
        el.textContent = size ? `v${version} · ${size}` : `v${version}`;
      });

      document.querySelectorAll(`[data-os-links="${appId}"]`).forEach((container) => {
        const links = [];
        if (winAsset) links.push(`<a href="${winAsset.browser_download_url}" download>Windows</a>`);
        if (macAsset) links.push(`<a href="${macAsset.browser_download_url}" download>macOS</a>`);
        if (linuxAsset) links.push(`<a href="${linuxAsset.browser_download_url}" download>Linux</a>`);
        links.push(`<a href="${release.html_url || RELEASES_PAGE}">Release notes</a>`);
        container.innerHTML = links.join(" · ");
      });
    });
  };

  // Download chooser modal
  const modal = document.getElementById("download-modal");
  const modalClose = document.getElementById("download-modal-close");
  let lastTrigger = null;

  const openModal = (trigger) => {
    if (!modal) return;
    lastTrigger = trigger || null;
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => modal.classList.add("is-open"));
    if (modalClose) modalClose.focus();
  };

  const closeModal = () => {
    if (!modal || modal.hidden) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    window.setTimeout(() => {
      modal.hidden = true;
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus();
      }
    }, 180);
  };

  document.querySelectorAll("[data-open-download-modal]").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn));
  });

  if (modalClose) {
    modalClose.addEventListener("click", closeModal);
  }

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  applyDownloadLinks();
})();
