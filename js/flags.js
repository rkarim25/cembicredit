/* js/flags.js — Credit Recommendations & Fundamental Flags Dashboard
   Consumes window.CEMBI_FLAGS (js/flags_data.js) or database/credit_flags.json fallback.
   Degrades gracefully when uncompiled; syncs filters with history.pushState / replaceState / popstate. */
(function () {
  "use strict";

  const F = window.CEMBIFormat || {
    escapeHtml: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"),
    notionUrl: (id) => (id ? "https://www.notion.so/" + String(id).replace(/-/g, "") : null)
  };

  let rawFlagsData = null;
  let normalizedRecords = [];

  function getIssuerMap() {
    const map = {};
    const list = (typeof MASTER_ISSUERS !== "undefined" && Array.isArray(MASTER_ISSUERS))
      ? MASTER_ISSUERS
      : (Array.isArray(window.MASTER_ISSUERS)
        ? window.MASTER_ISSUERS
        : (window.CEMBI_DATA && Array.isArray(window.CEMBI_DATA.issuers) ? window.CEMBI_DATA.issuers : []));
    list.forEach((item) => {
      const m = item && item.metadata;
      if (m && m.id) map[m.id] = item;
    });
    return map;
  }

  function normalizeDirection(dir) {
    const d = String(dir || "").trim().toLowerCase();
    if (d === "improving" || d === "positive" || d === "opportunity") return "improving";
    if (d === "deteriorating" || d === "negative" || d === "concern") return "deteriorating";
    if (d === "neutral" || d === "covered" || d === "stable") return "neutral";
    if (d === "watch" || d === "special_situation" || d === "mixed") return "watch";
    return "watch";
  }

  function normalizeDataset(data) {
    if (!data || typeof data !== "object") return [];
    const issuerMap = getIssuerMap();
    const out = [];
    const seen = new Set();

    const addRecord = (idHint, entry) => {
      if (!entry || typeof entry !== "object") return;
      const id = entry.id || entry.issuer_id || idHint;
      if (!id || seen.has(id)) return;
      seen.add(id);

      const iss = issuerMap[id];
      const meta = (iss && iss.metadata) || {};
      const flags = Array.isArray(entry.flags) ? entry.flags : [];
      if (!flags.length && !entry.recommendation) return;

      let direction = normalizeDirection(entry.direction || (flags[0] && flags[0].direction));
      if (direction === "neutral") {
        const hasWatchFlag = flags.some((fl) => fl && normalizeDirection(fl.direction) === "watch");
        if (hasWatchFlag) direction = "watch";
      }
      const defaultRec = direction === "improving"
        ? "Overweight / Opportunistic"
        : (direction === "deteriorating"
          ? "Underweight / Reduce"
          : (direction === "neutral" ? "Neutral / Covered" : "Hold / Watch"));

      out.push({
        id: id,
        name: entry.name || meta.name || id,
        ticker: entry.ticker || meta.ticker || id.toUpperCase(),
        sector: entry.sector || meta.sector || "Other",
        region: entry.region || meta.region || "EM",
        country: entry.country || meta.country || "n/a",
        rating: entry.rating || meta.rating || "NR",
        spread_bp: entry.spread_bp != null ? entry.spread_bp : meta.spread_bp,
        ytm: entry.ytm != null ? entry.ytm : meta.ytm,
        price: entry.price != null ? entry.price : meta.price,
        notion_id: entry.notion_id || meta.notion_id || null,
        direction: direction,
        recommendation: entry.recommendation || defaultRec,
        score: typeof entry.score === "number" ? entry.score : 0,
        flags: flags
      });
    };

    if (Array.isArray(data.list)) {
      data.list.forEach((item) => addRecord(item && (item.id || item.issuer_id), item));
    }
    if (data.issuers && typeof data.issuers === "object") {
      Object.entries(data.issuers).forEach(([k, v]) => addRecord(k, v));
    }

    return out;
  }

  function populateFilterDropdowns(records) {
    const flagTypes = new Set();
    const sectors = new Set();
    const regions = new Set();
    const countries = new Set();

    records.forEach((r) => {
      if (r.sector) sectors.add(r.sector);
      if (r.region) regions.add(r.region);
      if (r.country && r.country !== "n/a") countries.add(r.country);
      (r.flags || []).forEach((fl) => {
        if (fl && (fl.category || fl.code)) flagTypes.add(fl.category || fl.code);
      });
    });

    const fill = (id, vals) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const cur = sel.value;
      while (sel.options.length > 1) sel.remove(1);
      Array.from(vals).sort().forEach((v) => {
        const opt = document.createElement("option");
        opt.value = v;
        opt.textContent = String(v).replace(/_/g, " ");
        sel.appendChild(opt);
      });
      if (cur) sel.value = cur;
    };

    fill("flag-type-select", flagTypes);
    fill("flag-sector-select", sectors);
    fill("flag-region-select", regions);
    fill("flag-country-select", countries);
  }

  function updateKPIs(data, records) {
    const sum = (data && data.summary) || {};
    const imp = typeof sum.improving === "number" ? sum.improving : records.filter((r) => r.direction === "improving").length;
    const det = typeof sum.deteriorating === "number" ? sum.deteriorating : records.filter((r) => r.direction === "deteriorating").length;
    const wat = typeof sum.watch === "number" ? sum.watch : records.filter((r) => r.direction === "watch").length;
    const tot = typeof sum.total_flagged === "number" ? sum.total_flagged : records.length;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt("kpi-improving", imp);
    setTxt("kpi-deteriorating", det);
    setTxt("kpi-watch", wat);
    setTxt("kpi-total-flagged", tot);

    const universeSize = Object.keys(getIssuerMap()).length;
    setTxt("kpi-universe-coverage", universeSize ? `Across ${universeSize} covered issuers` : "Flagged issuers");

    const genEl = document.getElementById("flags-generated-at");
    if (genEl) {
      if (data && data.generated_at) {
        genEl.textContent = `Updated: ${data.generated_at}`;
      } else {
        genEl.textContent = "Awaiting flags compilation";
      }
    }
  }

  function getActiveFilters() {
    const activeTab = document.querySelector("#direction-tabs .tab-btn.active");
    return {
      direction: activeTab ? activeTab.getAttribute("data-dir") : "all",
      flag: document.getElementById("flag-type-select")?.value || "",
      sector: document.getElementById("flag-sector-select")?.value || "",
      region: document.getElementById("flag-region-select")?.value || "",
      country: document.getElementById("flag-country-select")?.value || "",
      q: (document.getElementById("flag-search-input")?.value || "").trim()
    };
  }

  function syncUrlFromFilters(mode) {
    if (!mode) return;
    const f = getActiveFilters();
    const p = new URLSearchParams();
    if (f.direction && f.direction !== "all") p.set("direction", f.direction);
    if (f.flag) p.set("flag", f.flag);
    if (f.sector) p.set("sector", f.sector);
    if (f.region) p.set("region", f.region);
    if (f.country) p.set("country", f.country);
    if (f.q) p.set("q", f.q);
    const qs = p.toString();
    const nextUrl = location.pathname + (qs ? "?" + qs : "") + location.hash;
    const curUrl = location.pathname + location.search + location.hash;
    if (nextUrl === curUrl) return;
    if (mode === "replace") history.replaceState({ flags: true }, "", nextUrl);
    else if (mode === "push") history.pushState({ flags: true }, "", nextUrl);
    if (window.CEMBIHeader && typeof window.CEMBIHeader.refreshCrumbs === "function") {
      window.CEMBIHeader.refreshCrumbs();
    }
  }

  function applyDirectionUI(dir) {
    const normalized = ["improving", "deteriorating", "watch"].includes(dir) ? dir : "all";
    document.querySelectorAll("#direction-tabs .tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-dir") === normalized);
    });
    document.querySelectorAll(".kpi-card-clickable").forEach((card) => {
      card.classList.toggle("is-selected", card.getAttribute("data-dir") === normalized);
    });
  }

  function applyStateFromUrl() {
    const p = new URLSearchParams(location.search);
    const dir = p.get("direction") || "all";
    applyDirectionUI(dir);
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
    setVal("flag-type-select", p.get("flag"));
    setVal("flag-sector-select", p.get("sector"));
    setVal("flag-region-select", p.get("region"));
    setVal("flag-country-select", p.get("country"));
    setVal("flag-search-input", p.get("q"));
    renderFlags(null);
    if (window.CEMBIHeader && typeof window.CEMBIHeader.refreshCrumbs === "function") {
      window.CEMBIHeader.refreshCrumbs();
    }
  }

  window.setFlagsDirection = function (dir) {
    applyDirectionUI(dir);
    renderFlags("push");
  };

  window.resetFlagsFilters = function () {
    applyDirectionUI("all");
    ["flag-type-select", "flag-sector-select", "flag-region-select", "flag-country-select", "flag-search-input"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    renderFlags("push");
  };

  function renderFlagCard(rec) {
    const dirClass = `flag-badge-${rec.direction}`;
    const cardAccent = `flag-card-${rec.direction}`;
    const dirLabel = rec.direction === "improving"
      ? "Improving"
      : (rec.direction === "deteriorating"
        ? "Deteriorating"
        : (rec.direction === "neutral" ? "Neutral / Covered" : "Watch"));
    const pillLabel = (rec.direction === "neutral" && rec.recommendation === "Neutral / Covered")
      ? "Neutral / Covered"
      : `${dirLabel} \u00b7 ${rec.recommendation}`;
    const notionHref = F.notionUrl(rec.notion_id);
    const spdStr = rec.spread_bp != null ? `+${rec.spread_bp} bp` : "n/a";
    const ytmStr = rec.ytm != null ? `${Number(rec.ytm).toFixed(2)}%` : "n/a";

    const flagsHtml = (rec.flags || []).map((fl) => {
      const fDir = normalizeDirection(fl.direction || rec.direction);
      const sev = String(fl.severity || "medium").toUpperCase();
      const sevClass = fDir === "improving"
        ? "badge-ig"
        : (fDir === "deteriorating" ? "badge-stress" : (fDir === "neutral" ? "flag-badge-neutral" : "badge-hy"));
      return `
        <div class="flag-item dir-${fDir}">
          <div class="flag-item-hdr">
            <span class="flag-item-title">${F.escapeHtml(fl.title || fl.code || "Fundamental Signal")}</span>
            <div style="display:flex; gap:5px; align-items:center;">
              ${fl.category ? `<span class="badge badge-sector" style="font-size:10px;">${F.escapeHtml(String(fl.category).replace(/_/g, " "))}</span>` : ""}
              <span class="badge ${sevClass}" style="font-size:10px;">${F.escapeHtml(sev)}</span>
            </div>
          </div>
          <div class="flag-metric-strip">
            <span>${F.escapeHtml(fl.metric_label || "Metric")}:</span>
            <span class="flag-metric-pill">${F.escapeHtml(fl.metric_value != null ? String(fl.metric_value) : "n/a")}</span>
            ${fl.period ? `<span class="badge flag-badge-neutral" style="font-size:10px;">${F.escapeHtml(fl.period)}</span>` : ""}
          </div>
          <p class="flag-explanation">${F.escapeHtml(fl.explanation || "")}</p>
          ${fl.source ? `<div class="flag-provenance">Source: <strong>${F.escapeHtml(fl.source)}</strong></div>` : ""}
        </div>
      `;
    }).join("");

    const displayTitle = (rec.ticker && !String(rec.name || "").toUpperCase().includes(`(${String(rec.ticker).toUpperCase()})`))
      ? `${F.escapeHtml(rec.name)} (${F.escapeHtml(rec.ticker)})`
      : F.escapeHtml(rec.name || rec.ticker || rec.id);

    return `
      <article class="flag-card ${cardAccent}" data-issuer-id="${F.escapeHtml(rec.id)}" data-direction="${F.escapeHtml(rec.direction)}">
        <div class="flag-card-top">
          <div style="min-width:0; max-width:100%; flex:1 1 240px;">
            <a class="flag-issuer-title" href="company.html?id=${encodeURIComponent(rec.id)}">${displayTitle}</a>
            <div class="flag-meta-row" style="margin-top:4px;">
              <span class="badge badge-sector">${F.escapeHtml(rec.sector)}</span>
              <span>${F.escapeHtml(rec.country)}</span>
              <span>&bull;</span>
              <strong>${F.escapeHtml(rec.rating)}</strong>
              <span>&bull;</span>
              <span>Spread: <strong>${spdStr}</strong> | YTM: <strong>${ytmStr}</strong></span>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
            <span class="rec-pill ${dirClass}">${F.escapeHtml(pillLabel)}</span>
            ${typeof rec.score === "number" ? `<span style="font-size:11px; color:var(--text-dim); font-weight:600; white-space:nowrap;">Signal Score: ${rec.score > 0 ? "+" : ""}${rec.score}</span>` : ""}
          </div>
        </div>

        <div class="flag-items-list">${flagsHtml}</div>

        <div class="flag-card-actions">
          <a href="company.html?id=${encodeURIComponent(rec.id)}" class="btn-action btn-primary" style="font-size:11.5px; padding:5px 11px;">Company Summary →</a>
          <a href="index.html?open=${encodeURIComponent(rec.id)}" class="btn-action" style="font-size:11.5px; padding:5px 10px;">Screener Drawer ↗</a>
          ${notionHref ? `<a href="${F.escapeHtml(notionHref)}" class="btn-action" target="_blank" rel="noopener" style="font-size:11.5px; padding:5px 10px;">📑 Notion Dossier ↗</a>` : ""}
        </div>
      </article>
    `;
  }

  function renderFlags(historyMode) {
    const emptyNotice = document.getElementById("flags-empty-notice");
    const resultsEl = document.getElementById("flags-results");
    const matchEl = document.getElementById("flags-match-count");
    if (!resultsEl) return;

    syncUrlFromFilters(historyMode);

    if (!normalizedRecords.length) {
      if (emptyNotice) emptyNotice.style.display = "block";
      resultsEl.innerHTML = "";
      if (matchEl) matchEl.textContent = "0 flagged issuers loaded";
      return;
    }

    if (emptyNotice) emptyNotice.style.display = "none";

    const f = getActiveFilters();
    const q = f.q.toLowerCase();

    const filtered = normalizedRecords.filter((rec) => {
      if (f.direction !== "all" && rec.direction !== f.direction) return false;
      if (f.sector && rec.sector !== f.sector) return false;
      if (f.region && rec.region !== f.region) return false;
      if (f.country && rec.country !== f.country) return false;
      if (f.flag) {
        const hasFlag = (rec.flags || []).some((fl) => (fl.category || fl.code) === f.flag);
        if (!hasFlag) return false;
      }
      if (q) {
        const flagText = (rec.flags || []).map((fl) => `${fl.title || ""} ${fl.metric_label || ""} ${fl.explanation || ""} ${fl.source || ""}`).join(" ");
        const hay = `${rec.name} ${rec.ticker} ${rec.sector} ${rec.country} ${rec.recommendation} ${flagText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (matchEl) {
      matchEl.textContent = `Showing ${filtered.length} of ${normalizedRecords.length} flagged issuers`;
    }

    if (!filtered.length) {
      resultsEl.innerHTML = `
        <div class="notice-banner notice-banner-info">
          <strong>No flagged issuers match the selected filters.</strong>
          <div style="margin-top:8px;">
            <button type="button" class="btn-action" onclick="resetFlagsFilters()">Clear all filters</button>
          </div>
        </div>
      `;
      return;
    }

    const groups = [
      { key: "improving", title: "Improving Credits & Opportunities", cls: "sec-improving", items: filtered.filter((r) => r.direction === "improving").sort((a, b) => (b.score || 0) - (a.score || 0)) },
      { key: "deteriorating", title: "Deteriorating Credits & Causes of Concern", cls: "sec-deteriorating", items: filtered.filter((r) => r.direction === "deteriorating").sort((a, b) => Math.abs(b.score || 0) - Math.abs(a.score || 0)) },
      { key: "watch", title: "Watch & Special Situations", cls: "sec-watch", items: filtered.filter((r) => r.direction === "watch").sort((a, b) => (b.spread_bp || 0) - (a.spread_bp || 0)) },
      { key: "neutral", title: "Neutral / Covered", cls: "sec-neutral", items: filtered.filter((r) => r.direction === "neutral").sort((a, b) => (b.spread_bp || 0) - (a.spread_bp || 0)) }
    ].filter((g) => g.items.length > 0);

    resultsEl.innerHTML = groups.map((g) => `
      <section>
        <div class="flags-section-hdr ${g.cls}">
          <h2>${g.title}</h2>
          <span class="badge flag-badge-neutral">${g.items.length} ${g.items.length === 1 ? "Issuer" : "Issuers"}</span>
        </div>
        <div class="flags-cards-grid">
          ${g.items.map(renderFlagCard).join("")}
        </div>
      </section>
    `).join("");
  }

  async function loadFlagsData() {
    if (window.CEMBI_FLAGS && typeof window.CEMBI_FLAGS === "object") {
      return window.CEMBI_FLAGS;
    }
    try {
      const resp = await fetch("database/credit_flags.json?ts=" + Date.now());
      if (resp.ok) {
        return await resp.json();
      }
    } catch (e) {
      // Graceful fallback when flags json has not yet been compiled
    }
    return null;
  }

  async function initFlagsPage() {
    rawFlagsData = await loadFlagsData();
    normalizedRecords = normalizeDataset(rawFlagsData);
    updateKPIs(rawFlagsData, normalizedRecords);
    populateFilterDropdowns(normalizedRecords);

    document.getElementById("flag-search-input")?.addEventListener("input", () => renderFlags("replace"));
    document.getElementById("flag-type-select")?.addEventListener("change", () => renderFlags("push"));
    document.getElementById("flag-sector-select")?.addEventListener("change", () => renderFlags("push"));
    document.getElementById("flag-region-select")?.addEventListener("change", () => renderFlags("push"));
    document.getElementById("flag-country-select")?.addEventListener("change", () => renderFlags("push"));

    window.addEventListener("popstate", applyStateFromUrl);
    applyStateFromUrl();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initFlagsPage);
  } else {
    initFlagsPage();
  }
})();
