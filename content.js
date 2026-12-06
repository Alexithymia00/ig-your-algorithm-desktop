(() => {
  "use strict";

  const STORAGE_KEY = "ig_your_algorithm_state_v1";

  const DEFAULT_STATE = {
    moreOf: [
      { label: "Mountaineering", editable: false },
      { label: "Artificial Intelligence", editable: false },
      { label: "CapCut Video Editing", editable: false },
      { label: "Skiing", editable: false },
      { label: "Character design", editable: true },
      { label: "Original characters", editable: true },
      { label: "Family", editable: true }
    ],
    suggested: [
      "Cultural exchange",
      "Drawing",
      "3D Animation",
      "Cybersecurity",
      "OSINT",
      "Prompt Engineering",
      "Web Development",
      "Film Photography",
      "Indie Games",
      "Sound Design",
      "Digital Painting",
      "Robotics",
      "UI/UX Design"
    ],
    lessOf: [],
    activeTopicFilter: null,
    filterMode: "blur", // "blur" | "hide"
    autoSkipReels: false
  };

  let state = structuredClone(DEFAULT_STATE);
  let modalOpen = false;
  let editingTarget = null; // { list: "moreOf"|"lessOf", index: number }
  let addingSection = null; // "moreOf" | "lessOf" | null
  let menuOpen = false;

  // --- Smooth Horizontal Wheel / Trackpad Scroll Helper ---
  function attachHorizontalWheelScroll(el) {
    if (!el || el.dataset.igYaWheelBound === "1") return;
    el.dataset.igYaWheelBound = "1";

    let targetScrollLeft = el.scrollLeft;
    let rafId = null;

    function animateScroll() {
      const diff = targetScrollLeft - el.scrollLeft;
      if (Math.abs(diff) < 0.5) {
        el.scrollLeft = targetScrollLeft;
        rafId = null;
        return;
      }
      el.scrollLeft += diff * 0.25;
      rafId = requestAnimationFrame(animateScroll);
    }

    el.addEventListener(
      "wheel",
      (e) => {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll <= 0) return;

        // If user is already swiping horizontally on a trackpad, let native scroll handle it
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          targetScrollLeft = el.scrollLeft;
          return;
        }

        if (e.deltaY !== 0) {
          e.preventDefault();
          e.stopPropagation();

          const unitMultiplier = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1;
          const delta = e.deltaY * unitMultiplier;

          if (rafId === null) {
            targetScrollLeft = el.scrollLeft;
          }
          targetScrollLeft = Math.max(0, Math.min(maxScroll, targetScrollLeft + delta));

          if (rafId === null) {
            rafId = requestAnimationFrame(animateScroll);
          }
        }
      },
      { passive: false }
    );
  }

  // --- Storage Helpers ---
  async function loadState() {
    try {
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        const res = await chrome.storage.local.get(STORAGE_KEY);
        if (res && res[STORAGE_KEY]) {
          state = { ...structuredClone(DEFAULT_STATE), ...res[STORAGE_KEY] };
          return;
        }
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) };
      }
    } catch (_) {}
  }

  function saveState() {
    try {
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        chrome.storage.local.set({ [STORAGE_KEY]: state });
      }
    } catch (_) {}
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  // --- Theme Detection ---
  function syncThemeClass() {
    const bg = getComputedStyle(document.body).backgroundColor;
    const isLight = bg && (bg.includes("255, 255, 255") || bg.includes("250, 250, 250"));
    document.documentElement.classList.toggle("ig-ya-light", Boolean(isLight));
  }

  // --- Toast Helper ---
  function showToast(msg) {
    document.querySelectorAll(".ig-ya-toast").forEach((el) => el.remove());
    const toast = document.createElement("div");
    toast.className = "ig-ya-toast";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2600);
  }

  // --- Route Detection ---
  function getRouteType() {
    const p = window.location.pathname;
    if (p.startsWith("/explore")) return "explore";
    if (p.startsWith("/reels")) return "reels";
    return null;
  }

  // --- Summary Generator ---
  function buildSummaryText() {
    const top = state.moreOf.slice(0, 3).map((t) => t.label.toLowerCase());
    if (top.length === 0) {
      return "Add topics below to customize what you see on Instagram.";
    }
    if (top.length === 1) {
      return `Lately you've been into ${top[0]}.`;
    }
    if (top.length === 2) {
      return `Lately you've been into ${top[0]} and ${top[1]}.`;
    }
    return `Lately you've been into ${top[0]}, ${top[1]} and ${top[2]}.`;
  }

  // --- Topic Matching & DOM Filtering ---
  function tokenizeTopic(topic) {
    return topic
      .toLowerCase()
      .split(/[\s,/&+-]+/)
      .filter((w) => w.length >= 3);
  }

  function matchesTopicList(text, topicList) {
    if (!text) return null;
    const lower = text.toLowerCase();
    for (const item of topicList) {
      const label = typeof item === "string" ? item : item.label;
      const full = label.toLowerCase().trim();
      if (!full) continue;
      if (lower.includes(full)) return label;
      const tokens = tokenizeTopic(full);
      if (tokens.length > 1 && tokens.every((tk) => lower.includes(tk))) {
        return label;
      }
    }
    return null;
  }

  function extractItemText(el) {
    const parts = [];
    el.querySelectorAll("img[alt]").forEach((img) => {
      if (img.alt) parts.push(img.alt);
    });
    el.querySelectorAll("a[href]").forEach((a) => {
      if (a.getAttribute("aria-label")) parts.push(a.getAttribute("aria-label"));
    });
    if (el.innerText) parts.push(el.innerText);
    return parts.join(" ").slice(0, 1500);
  }

  function applyFeedFiltering() {
    const route = getRouteType();
    if (!route) return;

    let mutedCount = 0;
    let boostedCount = 0;

    if (route === "explore") {
      const main = document.querySelector("main") || document.body;
      const tiles = main.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]');
      tiles.forEach((tile) => {
        const card = tile.closest("div[style], div._aagv, div._ac7v > div") || tile.parentElement || tile;
        if (!card || card.closest(".ig-ya-bar-wrapper") || card.closest(".ig-ya-modal")) return;

        if (card.dataset.igYaRevealed === "1") return;
        card.classList.remove("ig-ya-item-hidden", "ig-ya-item-blurred", "ig-ya-item-boosted");
        card.querySelectorAll(".ig-ya-mute-overlay, .ig-ya-boost-badge").forEach((n) => n.remove());

        const text = extractItemText(card);
        const mutedMatch = matchesTopicList(text, state.lessOf);
        if (mutedMatch) {
          mutedCount++;
          if (state.filterMode === "hide") {
            card.classList.add("ig-ya-item-hidden");
          } else {
            card.classList.add("ig-ya-item-blurred");
            const overlay = document.createElement("div");
            overlay.className = "ig-ya-mute-overlay";
            overlay.innerHTML = `<span>Muted: <strong>${escapeHtml(mutedMatch)}</strong></span>`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = "Show anyway";
            btn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              card.dataset.igYaRevealed = "1";
              card.classList.remove("ig-ya-item-blurred");
              overlay.remove();
            });
            overlay.appendChild(btn);
            card.appendChild(overlay);
          }
          return;
        }

        if (state.activeTopicFilter) {
          const activeMatch = matchesTopicList(text, [state.activeTopicFilter]);
          if (!activeMatch) {
            card.classList.add("ig-ya-item-hidden");
            return;
          }
        }

        const boostMatch = matchesTopicList(text, state.moreOf);
        if (boostMatch) {
          boostedCount++;
          card.classList.add("ig-ya-item-boosted");
          const badge = document.createElement("div");
          badge.className = "ig-ya-boost-badge";
          badge.textContent = boostMatch;
          card.appendChild(badge);
        }
      });
    } else if (route === "reels") {
      const main = document.querySelector("main") || document.body;
      const reelBlocks = main.querySelectorAll("video");
      reelBlocks.forEach((vid) => {
        const container = vid.closest("div[role='presentation'], article, section > div > div") || vid.parentElement;
        if (!container || container.dataset.igYaRevealed === "1") return;

        container.classList.remove("ig-ya-item-blurred", "ig-ya-item-boosted");
        container.querySelectorAll(".ig-ya-mute-overlay, .ig-ya-boost-badge").forEach((n) => n.remove());

        const text = extractItemText(container);
        const mutedMatch = matchesTopicList(text, state.lessOf);
        if (mutedMatch) {
          mutedCount++;
          container.classList.add("ig-ya-item-blurred");
          const overlay = document.createElement("div");
          overlay.className = "ig-ya-mute-overlay";
          overlay.innerHTML = `<span>Muted topic: <strong>${escapeHtml(mutedMatch)}</strong></span>`;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = "Show Reel";
          btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            container.dataset.igYaRevealed = "1";
            container.classList.remove("ig-ya-item-blurred");
            overlay.remove();
          });
          overlay.appendChild(btn);
          container.appendChild(overlay);

          if (state.autoSkipReels && !vid.paused) {
            vid.pause();
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
          }
          return;
        }

        const boostMatch = matchesTopicList(text, state.moreOf);
        if (boostMatch) {
          boostedCount++;
          const badge = document.createElement("div");
          badge.className = "ig-ya-boost-badge";
          badge.textContent = `For you · ${boostMatch}`;
          container.appendChild(badge);
        }
      });
    }

    const statusEl = document.querySelector(".ig-ya-status-pill");
    if (statusEl) {
      const parts = [];
      if (boostedCount > 0) parts.push(`${boostedCount} matched`);
      if (mutedCount > 0) parts.push(`${mutedCount} muted`);
      statusEl.textContent = parts.join(" · ");
    }
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // --- Render Horizontal Topic Bar ---
  function ensureBarMounted() {
    const route = getRouteType();
    const existing = document.getElementById("ig-ya-bar-wrapper");

    if (!route) {
      if (existing) existing.remove();
      return;
    }

    const main = document.querySelector("main");
    if (!main) return;

    if (existing) {
      existing.classList.toggle("ig-ya-reels-mode", route === "reels");
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.id = "ig-ya-bar-wrapper";
    wrapper.className = `ig-ya-bar-wrapper ${route === "reels" ? "ig-ya-reels-mode" : ""}`;

    if (route === "explore") {
      const searchInput = main.querySelector('input[placeholder*="Search"], input[aria-label*="Search"]');
      const searchContainer = searchInput ? searchInput.closest("div")?.parentElement?.parentElement : null;
      if (searchContainer && searchContainer.parentElement) {
        searchContainer.insertAdjacentElement("afterend", wrapper);
      } else {
        main.prepend(wrapper);
      }
    } else {
      main.prepend(wrapper);
    }

    renderBar();
  }

  function renderBar() {
    const wrapper = document.getElementById("ig-ya-bar-wrapper");
    if (!wrapper) return;

    wrapper.innerHTML = "";
    const bar = document.createElement("div");
    bar.className = "ig-ya-bar";

    const tuneBtn = document.createElement("button");
    tuneBtn.type = "button";
    tuneBtn.className = "ig-ya-tune-btn";
    tuneBtn.title = "Customize your algorithm";
    tuneBtn.innerHTML = `
      <svg viewBox="0 0 24 24">
        <line x1="4" y1="7" x2="20" y2="7"></line>
        <circle cx="9" cy="7" r="2.5" fill="currentColor"></circle>
        <line x1="4" y1="17" x2="20" y2="17"></line>
        <circle cx="15" cy="17" r="2.5" fill="currentColor"></circle>
      </svg>
      <span>Your algorithm</span>
    `;
    tuneBtn.addEventListener("click", () => {
      modalOpen = true;
      renderModal();
    });
    bar.appendChild(tuneBtn);

    state.moreOf.forEach((item) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `ig-ya-chip ${state.activeTopicFilter === item.label ? "active" : ""}`;
      chip.textContent = item.label;
      chip.title = `Filter feed by "${item.label}" (Shift+Click to search Instagram)`;
      chip.addEventListener("click", (e) => {
        if (e.shiftKey) {
          window.location.href = `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(item.label)}`;
          return;
        }
        state.activeTopicFilter = state.activeTopicFilter === item.label ? null : item.label;
        saveState();
        renderBar();
        applyFeedFiltering();
      });
      bar.appendChild(chip);
    });

    if (state.activeTopicFilter) {
      const searchLink = document.createElement("button");
      searchLink.type = "button";
      searchLink.className = "ig-ya-chip";
      searchLink.textContent = `Search "${state.activeTopicFilter}" ↗`;
      searchLink.addEventListener("click", () => {
        window.location.href = `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(state.activeTopicFilter)}`;
      });
      bar.appendChild(searchLink);
    }

    const status = document.createElement("span");
    status.className = "ig-ya-status-pill";
    bar.appendChild(status);

    wrapper.appendChild(bar);
    attachHorizontalWheelScroll(bar);
  }

  // --- Render "Your algorithm" Modal ---
  function renderModal() {
    document.querySelectorAll(".ig-ya-backdrop").forEach((el) => el.remove());
    if (!modalOpen) return;

    const backdrop = document.createElement("div");
    backdrop.className = "ig-ya-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ig-ya-modal";

    const header = document.createElement("div");
    header.className = "ig-ya-modal-header";
    header.innerHTML = `
      <div class="ig-ya-modal-header-left">
        <button type="button" class="ig-ya-icon-btn" id="ig-ya-close-btn" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </button>
        <h2 class="ig-ya-modal-title">Your algorithm</h2>
      </div>
      <div class="ig-ya-modal-actions">
        <button type="button" class="ig-ya-icon-btn" id="ig-ya-menu-btn" aria-label="Options">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="5" r="1.8"></circle>
            <circle cx="12" cy="12" r="1.8"></circle>
            <circle cx="12" cy="19" r="1.8"></circle>
          </svg>
        </button>
        <button type="button" class="ig-ya-icon-btn" id="ig-ya-share-btn" aria-label="Copy summary">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </div>
    `;

    if (menuOpen) {
      const dropdown = document.createElement("div");
      dropdown.className = "ig-ya-menu-dropdown";
      dropdown.innerHTML = `
        <button type="button" class="ig-ya-menu-item" id="ig-ya-toggle-mode">
          <span>Muted items</span>
          <strong>${state.filterMode === "blur" ? "Blur" : "Hide"}</strong>
        </button>
        <button type="button" class="ig-ya-menu-item" id="ig-ya-toggle-autoskip">
          <span>Auto-skip muted Reels</span>
          <strong>${state.autoSkipReels ? "On" : "Off"}</strong>
        </button>
        <button type="button" class="ig-ya-menu-item" id="ig-ya-reset-btn">
          <span>Reset to defaults</span>
        </button>
      `;
      header.querySelector(".ig-ya-modal-actions").appendChild(dropdown);
    }

    modal.appendChild(header);

    const body = document.createElement("div");
    body.className = "ig-ya-modal-body";

    const summary = document.createElement("h3");
    summary.className = "ig-ya-summary";
    summary.textContent = buildSummaryText();
    body.appendChild(summary);

    // Section 1: What you want to see more of
    const moreSection = document.createElement("div");
    moreSection.className = "ig-ya-section";
    moreSection.innerHTML = `
      <div class="ig-ya-section-title">What you want to see more of</div>
      <div class="ig-ya-section-sub">Based on your activity, summarized by AI ›</div>
    `;

    const moreGrid = document.createElement("div");
    moreGrid.className = "ig-ya-pill-grid";

    state.moreOf.forEach((item, idx) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "ig-ya-pill ig-ya-pill-solid";
      pill.innerHTML = `${item.editable ? "✏️ " : ""}${escapeHtml(item.label)}`;
      pill.addEventListener("click", () => {
        editingTarget = editingTarget?.list === "moreOf" && editingTarget.index === idx ? null : { list: "moreOf", index: idx };
        renderModal();
      });
      moreGrid.appendChild(pill);
    });

    const addMoreBtn = document.createElement("button");
    addMoreBtn.type = "button";
    addMoreBtn.className = "ig-ya-pill ig-ya-pill-outline";
    addMoreBtn.textContent = "+ Add";
    addMoreBtn.addEventListener("click", () => {
      addingSection = addingSection === "moreOf" ? null : "moreOf";
      renderModal();
    });
    moreGrid.appendChild(addMoreBtn);

    moreSection.appendChild(moreGrid);

    // Horizontally Scrollable Suggestions Carousel (no click-to-expand, all items accessible)
    if (state.suggested.length > 0) {
      const sugLabel = document.createElement("div");
      sugLabel.className = "ig-ya-suggestions-label";
      sugLabel.textContent = "Suggested topics (scroll horizontally)";
      moreSection.appendChild(sugLabel);

      const sugCarousel = document.createElement("div");
      sugCarousel.className = "ig-ya-suggestions-carousel";

      state.suggested.forEach((topic) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "ig-ya-pill ig-ya-pill-outline";
        pill.textContent = `+ ${topic}`;
        pill.addEventListener("click", () => {
          state.suggested = state.suggested.filter((t) => t !== topic);
          state.moreOf.push({ label: topic, editable: true });
          saveState();
          renderBar();
          renderModal();
          applyFeedFiltering();
        });
        sugCarousel.appendChild(pill);
      });

      moreSection.appendChild(sugCarousel);
      attachHorizontalWheelScroll(sugCarousel);
    }

    if (editingTarget?.list === "moreOf") {
      moreSection.appendChild(buildEditPopover("moreOf", editingTarget.index));
    }
    if (addingSection === "moreOf") {
      moreSection.appendChild(buildAddInput("moreOf"));
    }

    body.appendChild(moreSection);

    // Section 2: What you want to see less of
    const lessSection = document.createElement("div");
    lessSection.className = "ig-ya-section";
    lessSection.innerHTML = `<div class="ig-ya-section-title">What you want to see less of</div>`;

    const lessGrid = document.createElement("div");
    lessGrid.className = "ig-ya-pill-grid";
    lessGrid.style.marginTop = "12px";

    state.lessOf.forEach((topic, idx) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "ig-ya-pill ig-ya-pill-less";
      pill.textContent = `${topic} ×`;
      pill.addEventListener("click", () => {
        state.lessOf.splice(idx, 1);
        saveState();
        renderModal();
        applyFeedFiltering();
      });
      lessGrid.appendChild(pill);
    });

    const addLessBtn = document.createElement("button");
    addLessBtn.type = "button";
    addLessBtn.className = "ig-ya-pill ig-ya-pill-outline";
    addLessBtn.textContent = "+ Add";
    addLessBtn.addEventListener("click", () => {
      addingSection = addingSection === "lessOf" ? null : "lessOf";
      renderModal();
    });
    lessGrid.appendChild(addLessBtn);

    lessSection.appendChild(lessGrid);

    if (addingSection === "lessOf") {
      lessSection.appendChild(buildAddInput("lessOf"));
    }

    body.appendChild(lessSection);

    const footer = document.createElement("div");
    footer.className = "ig-ya-footer-note";
    footer.textContent =
      "Desktop client-side controls: 'Less of' topics immediately blur or hide matching Explore tiles and Reels. Clicking a topic in the top bar filters your view (Shift+Click searches Instagram).";
    body.appendChild(footer);

    modal.appendChild(body);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    modal.querySelector("#ig-ya-close-btn")?.addEventListener("click", closeModal);
    modal.querySelector("#ig-ya-menu-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      menuOpen = !menuOpen;
      renderModal();
    });
    modal.querySelector("#ig-ya-share-btn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(buildSummaryText());
      showToast("Algorithm summary copied");
    });
    modal.querySelector("#ig-ya-toggle-mode")?.addEventListener("click", () => {
      state.filterMode = state.filterMode === "blur" ? "hide" : "blur";
      saveState();
      renderModal();
      applyFeedFiltering();
    });
    modal.querySelector("#ig-ya-toggle-autoskip")?.addEventListener("click", () => {
      state.autoSkipReels = !state.autoSkipReels;
      saveState();
      renderModal();
    });
    modal.querySelector("#ig-ya-reset-btn")?.addEventListener("click", () => {
      state = structuredClone(DEFAULT_STATE);
      menuOpen = false;
      saveState();
      renderBar();
      renderModal();
      applyFeedFiltering();
      showToast("Reset to default topics");
    });
  }

  function buildEditPopover(listName, idx) {
    const item = state[listName][idx];
    const pop = document.createElement("div");
    pop.className = "ig-ya-popover";
    pop.innerHTML = `<span><strong>${escapeHtml(item.label)}</strong>:</span>`;

    const moveBtn = document.createElement("button");
    moveBtn.type = "button";
    moveBtn.className = "ig-ya-popover-btn";
    moveBtn.textContent = "Move to 'See less of'";
    moveBtn.addEventListener("click", () => {
      state.moreOf.splice(idx, 1);
      if (!state.lessOf.includes(item.label)) state.lessOf.push(item.label);
      editingTarget = null;
      saveState();
      renderBar();
      renderModal();
      applyFeedFiltering();
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "ig-ya-popover-btn danger";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      state.moreOf.splice(idx, 1);
      if (state.activeTopicFilter === item.label) state.activeTopicFilter = null;
      editingTarget = null;
      saveState();
      renderBar();
      renderModal();
      applyFeedFiltering();
    });

    pop.append(moveBtn, removeBtn);
    return pop;
  }

  function buildAddInput(section) {
    const row = document.createElement("form");
    row.className = "ig-ya-inline-add";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "ig-ya-input";
    input.placeholder = section === "moreOf" ? "Add a topic to see more of..." : "Add a topic to see less of...";

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "ig-ya-submit-btn";
    submit.textContent = "Add";

    row.append(input, submit);
    setTimeout(() => input.focus(), 20);

    row.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      if (section === "moreOf") {
        if (!state.moreOf.some((t) => t.label.toLowerCase() === val.toLowerCase())) {
          state.moreOf.push({ label: val, editable: true });
        }
      } else {
        if (!state.lessOf.some((t) => t.toLowerCase() === val.toLowerCase())) {
          state.lessOf.push(val);
        }
      }
      addingSection = null;
      saveState();
      renderBar();
      renderModal();
      applyFeedFiltering();
    });

    return row;
  }

  function closeModal() {
    modalOpen = false;
    menuOpen = false;
    editingTarget = null;
    addingSection = null;
    document.querySelectorAll(".ig-ya-backdrop").forEach((el) => el.remove());
  }

  // --- SPA Navigation & MutationObserver ---
  function hookSpaNavigation() {
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    const onNav = () => setTimeout(tick, 250);

    history.pushState = function (...args) {
      const ret = origPush.apply(this, args);
      onNav();
      return ret;
    };
    history.replaceState = function (...args) {
      const ret = origReplace.apply(this, args);
      onNav();
      return ret;
    };
    window.addEventListener("popstate", onNav);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modalOpen) closeModal();
    });
  }

  let filterTimer = null;
  function scheduleFilter() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => {
      syncThemeClass();
      ensureBarMounted();
      applyFeedFiltering();
    }, 180);
  }

  function tick() {
    syncThemeClass();
    ensureBarMounted();
    applyFeedFiltering();
  }

  // --- Init ---
  async function init() {
    await loadState();
    hookSpaNavigation();
    tick();

    const observer = new MutationObserver(() => scheduleFilter());
    observer.observe(document.body, { childList: true, subtree: true });

    if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg?.type === "OPEN_YOUR_ALGORITHM") {
          modalOpen = true;
          renderModal();
        }
      });
    }
  }

  init();
})();
