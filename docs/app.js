(() => {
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

  // Hero stage switcher
  const heroTabs = document.querySelectorAll("[data-hero-tab]");
  const heroImg = document.getElementById("hero-stage-img");
  const heroFormat = document.getElementById("hero-stage-format");

  heroTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      heroTabs.forEach((t) => t.setAttribute("aria-selected", "false"));
      tab.setAttribute("aria-selected", "true");
      if (heroImg) {
        heroImg.src = tab.getAttribute("data-img") || "";
        heroImg.alt = tab.getAttribute("data-alt") || "";
      }
      if (heroFormat) {
        heroFormat.textContent = tab.getAttribute("data-format") || "";
      }
    });
  });

  // Generic screenshot switcher for Prosa & Board sections
  const bindSwitcher = (groupName, imgId, captionId, tagId) => {
    const tabs = document.querySelectorAll(`[data-group="${groupName}"]`);
    const img = document.getElementById(imgId);
    const caption = document.getElementById(captionId);
    const tag = document.getElementById(tagId);

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => t.setAttribute("aria-selected", "false"));
        tab.setAttribute("aria-selected", "true");
        if (img) {
          img.src = tab.getAttribute("data-img") || "";
          img.alt = tab.getAttribute("data-alt") || "";
        }
        if (caption) {
          caption.textContent = tab.getAttribute("data-caption") || "";
        }
        if (tag) {
          tag.textContent = tab.getAttribute("data-tag") || "";
        }
      });
    });
  };

  bindSwitcher("prosa", "prosa-shot", "prosa-caption", "prosa-tag");
  bindSwitcher("board", "board-shot", "board-caption", "board-tag");
})();
