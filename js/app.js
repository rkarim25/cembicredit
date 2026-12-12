/* js/app.js — CEMBI Credit Master Platform Client Application Engine
   Handles Screener (index.html), Trends (trends.html), and Footnotes (notes.html).
   Requires js/formatters.js (window.CEMBIFormat) on screener pages. */

(function () {
  "use strict";

  const F = window.CEMBIFormat || {
    currencySymbol: (c) => (!c ? "" : ({ USD: "$", EUR: "€", GBP: "£" }[String(c).toUpperCase()] || String(c).toUpperCase() + " ")),
    formatMoney: (v, c, d = 1, s = "M") => (v == null || v === "" || Number.isNaN(Number(v)) ? "n/a" : (Number(v) < 0 ? "-" : "") + (F.currencySymbol ? "" : "") + Math.abs(Number(v)).toFixed(d) + (s || "")),
    formatOutflow: (v, c, d = 1, s = "M") => (v == null || v === "" || Number.isNaN(Number(v)) ? "n/a" : "-" + Math.abs(Number(v)).toFixed(d) + (s || "")),
    formatDelta: (v, c, d = 1, s = "M") => (v == null || v === "" || Number.isNaN(Number(v)) ? "n/a" : (Number(v) > 0 ? "+" : (Number(v) < 0 ? "-" : "")) + Math.abs(Number(v)).toFixed(d) + (s || "")),
    formatPct: (v, d = 1) => (v == null || v === "" || Number.isNaN(Number(v)) ? "n/a" : Number(v).toFixed(d) + "%"),
    formatRatio: (v, d = 2, s = "x") => (v == null || v === "" || Number.isNaN(Number(v)) ? "n/a" : Number(v).toFixed(d) + s),
    escapeHtml: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"),
    latestReportedRow: (item) => ({ annual: null, interim: null, primary: (item && item.financials_multi_year && item.financials_multi_year[0]) || null, period: null, interimPeriod: null, currency: null }),
    notionUrl: (id) => (id ? "https://www.notion.so/" + String(id).replace(/-/g, "") : null),
    isModelVerified: (item) => Boolean(item && (item.model_verified === true || (item.metadata && item.metadata.model_verified === true))),
    modelDownloadUrl: () => null,
    issuerType: (m) => (String((m && m.metadata ? m.metadata.type : m && m.type) || "").toLowerCase() === "bank" ? "bank" : "corp")
  };

  function getAllIssuers() {
    if (typeof MASTER_ISSUERS !== "undefined" && Array.isArray(MASTER_ISSUERS)) return MASTER_ISSUERS;
    if (Array.isArray(window.MASTER_ISSUERS)) return window.MASTER_ISSUERS;
    if (window.CEMBI_DATA) {
      if (Array.isArray(window.CEMBI_DATA.issuers)) return window.CEMBI_DATA.issuers;
      if (typeof window.CEMBI_DATA === "object") return Object.values(window.CEMBI_DATA);
    }
    return [];
  }

  function getAllAnnotations() {
    if (typeof MASTER_ANNOTATIONS !== "undefined" && Array.isArray(MASTER_ANNOTATIONS)) return MASTER_ANNOTATIONS;
    if (Array.isArray(window.MASTER_ANNOTATIONS)) return window.MASTER_ANNOTATIONS;
    if (window.CEMBI_DATA && Array.isArray(window.CEMBI_DATA.annotations)) return window.CEMBI_DATA.annotations;
    return [];
  }

  let currentView = "corp"; // 'corp' or 'bank'
  let hasRenderedInitial = false;
  let filteredIssuers = [];
  let sortCol = "spread_bp";
  let sortAsc = false;
  let expandedIssuerId = null;
  let resizeObserverAttached = false;

  const DEFAULT_MAX_LEV = 12.0;

  function safeHttpUrl(u) {
    if (!u || typeof u !== "string") return null;
    const trimmed = u.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  }

  function comparePeriodLabels(a, b) {
    if (F && typeof F.comparePeriods === "function") return F.comparePeriods(a, b);
    const rank = (p) => {
      const s = String(p || "").trim();
      let m = s.match(/^(\d{4})A$/i);
      if (m) return Number(m[1]) * 100 + 90;
      m = s.match(/^FY[-_ ]?(\d{2,4})$/i);
      if (m) return (m[1].length === 4 ? Number(m[1]) : 2000 + Number(m[1])) * 100 + 90;
      m = s.match(/^(\d{4})E$/i);
      if (m) return Number(m[1]) * 100 + 95;
      m = s.match(/^LTM[-_ ]?(?:([1-4])Q|([12])H)[-_ ]?(\d{2}|\d{4})$/i);
      if (m) {
        const yr = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
        return yr * 100 + (m[1] ? Number(m[1]) * 18 + 2 : 38);
      }
      m = s.match(/^(\d+)M(\d{2})$/i);
      if (m) return (2000 + Number(m[2])) * 100 + Number(m[1]) * 6 + 1;
      m = s.match(/^(?:H([12])|([12])H)(?:[-_ ]?FY)?[-_ ]?(\d{2})$/i);
      if (m) return (2000 + Number(m[3])) * 100 + (Number(m[1] || m[2]) === 1 ? 35 : 75);
      m = s.match(/^(?:Q([1-4])|([1-4])Q)(?:[-_ ]?FY)?[-_ ]?(\d{2})$/i);
      if (m) return (2000 + Number(m[3])) * 100 + Number(m[1] || m[2]) * 18;
      return 0;
    };
    const ra = rank(a);
    const rb = rank(b);
    return ra !== rb ? ra - rb : String(a || "").localeCompare(String(b || ""));
  }

  document.addEventListener("DOMContentLoaded", () => {
    const issuers = getAllIssuers();
    if (!issuers.length && !document.getElementById("notes-container")) {
      console.error("MASTER_ISSUERS not loaded.");
    }

    if (document.getElementById("issuers-tbody")) {
      initScreener();
    } else if (document.getElementById("trendCanvas")) {
      initTrendChart();
    } else if (document.getElementById("notes-container")) {
      initNotesSearch();
    }
  });

  // Safe compatibility redirect (retired modal)
  window.openInstitutionalModel = function (id) {
    if (!id) return;
    location.href = "company.html?id=" + encodeURIComponent(id);
  };

  window.toggleFinancialObservations = function (id) {
    const panel = document.getElementById("obs-panel-" + id);
    const btn = document.getElementById("btn-obs-" + id);
    if (!panel) return;
    if (panel.style.display === "none" || !panel.style.display) {
      panel.style.display = "block";
      if (btn) btn.textContent = "🔽 Hide Analyst Observations & Explanations";
    } else {
      panel.style.display = "none";
      if (btn) btn.textContent = "💬 Show Analyst Observations & Explanations";
    }
    syncExpandBoxWidths();
  };

  // ----------------- EXPAND-BOX WIDTH SYNC (ZERO CLIPPING) -----------------
  function syncExpandBoxWidths() {
    const tc = document.getElementById("screener-table-container") || document.querySelector(".table-container");
    if (!tc) return;
    const cw = tc.clientWidth;
    if (!cw) return;
    const inner = Math.max(240, cw - 24);
    tc.style.setProperty("--tc-inner-width", inner + "px");
    const openBoxes = tc.querySelectorAll(".expand-row[style*='table-row'] .expand-box, .expand-row.is-open .expand-box");
    openBoxes.forEach((box) => {
      box.style.width = inner + "px";
      box.style.maxWidth = inner + "px";
      box.style.left = "10px";
    });
  }
  window.syncExpandBoxWidths = syncExpandBoxWidths;

  function attachResizeSync() {
    if (resizeObserverAttached) return;
    resizeObserverAttached = true;
    const tc = document.getElementById("screener-table-container") || document.querySelector(".table-container");
    if (tc && typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => syncExpandBoxWidths());
      ro.observe(tc);
    }
    window.addEventListener("resize", syncExpandBoxWidths);
  }

  // ----------------- PERIOD & METRIC RESOLUTION -----------------
  function pickMetric(rep, field) {
    if (!rep) return { val: null, period: null, currency: null };
    if (rep.primary && rep.primary[field] !== null && rep.primary[field] !== undefined && rep.primary[field] !== "") {
      return { val: rep.primary[field], period: rep.primary.period, currency: rep.primary.currency || rep.currency };
    }
    if (rep.interim && rep.interim[field] !== null && rep.interim[field] !== undefined && rep.interim[field] !== "") {
      return { val: rep.interim[field], period: rep.interim.period, currency: rep.interim.currency || rep.currency };
    }
    return { val: null, period: rep.period || rep.interimPeriod || null, currency: rep.currency || null };
  }

  function nextForecastRow(item) {
    const rows = (item && Array.isArray(item.financials_multi_year)) ? item.financials_multi_year : [];
    const fc = rows.filter((r) => r && r.period && /E$/i.test(String(r.period).trim()));
    if (!fc.length) return null;
    fc.sort((a, b) => String(a.period).localeCompare(String(b.period)));
    return fc[0];
  }

  function getRatingBadgeClass(rating, spreadBp) {
    const r = String(rating || "").toUpperCase();
    if (spreadBp != null && Number(spreadBp) >= 700) return "badge-stress";
    if (/(?:^|[\s/])(CCC|CC|C\b|RD|SD|D\b)/.test(r) || r.includes("CAA") || r.includes("CA ")) return "badge-stress";
    if (/(?:^|[\s/])(AAA|AA[+-]?|A[123+-]?|BBB[+-]?)\b/.test(r)) return "badge-ig";
    return "badge-hy";
  }

  // ----------------- URL HISTORY SYNC -----------------
  function buildUrlFromState() {
    const params = new URLSearchParams();
    if (currentView !== "corp") params.set("type", currentView);
    const q = (document.getElementById("search-input")?.value || "").trim();
    const sec = document.getElementById("sector-select")?.value || "";
    const reg = document.getElementById("region-select")?.value || "";
    const ctry = document.getElementById("country-select")?.value || "";
    const rat = document.getElementById("rating-select")?.value || "";
    const lev = document.getElementById("max-leverage")?.value || String(DEFAULT_MAX_LEV);
    const spd = document.getElementById("min-spread")?.value || "0";

    if (q) params.set("q", q);
    if (sec) params.set("sector", sec);
    if (reg) params.set("region", reg);
    if (ctry) params.set("country", ctry);
    if (rat) params.set("rating", rat);
    if (parseFloat(lev) < DEFAULT_MAX_LEV) params.set("lev", lev);
    if (parseInt(spd, 10) > 0) params.set("spread", spd);
    if (sortCol !== "spread_bp") params.set("sort", sortCol);
    if (sortAsc) params.set("dir", "asc");
    if (expandedIssuerId) params.set("open", expandedIssuerId);

    const qs = params.toString();
    return location.pathname + (qs ? "?" + qs : "") + location.hash;
  }

  function syncUrl(mode) {
    if (!mode) return;
    const nextUrl = buildUrlFromState();
    const currentUrl = location.pathname + location.search + location.hash;
    if (nextUrl === currentUrl) return;
    if (mode === "replace") {
      history.replaceState({ screener: true }, "", nextUrl);
    } else if (mode === "push") {
      history.pushState({ screener: true }, "", nextUrl);
    }
    if (window.CEMBIHeader && typeof window.CEMBIHeader.refreshCrumbs === "function") {
      window.CEMBIHeader.refreshCrumbs();
    }
  }

  function applyStateFromUrl() {
    const params = new URLSearchParams(location.search);
    const typeParam = params.get("type");
    currentView = typeParam === "bank" ? "bank" : "corp";

    const q = params.get("q") || "";
    const sec = params.get("sector") || "";
    const reg = params.get("region") || "";
    const ctry = params.get("country") || "";
    const rat = params.get("rating") || "";
    const lev = params.get("lev") || String(DEFAULT_MAX_LEV);
    const spd = params.get("spread") || "0";
    sortCol = params.get("sort") || "spread_bp";
    sortAsc = params.get("dir") === "asc";
    expandedIssuerId = params.get("open") || null;

    // If ?open=<id> targets a bank while type omitted, auto-switch tab so row is visible
    if (expandedIssuerId && !typeParam) {
      const found = getAllIssuers().find((i) => i && i.metadata && i.metadata.id === expandedIssuerId);
      if (found) currentView = F.issuerType(found);
    }

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("search-input", q);
    setVal("sector-select", sec);
    setVal("region-select", reg);
    setVal("country-select", ctry);
    setVal("rating-select", rat);
    setVal("max-leverage", lev);
    setVal("min-spread", spd);

    const levLbl = document.getElementById("leverage-val");
    if (levLbl) levLbl.textContent = parseFloat(lev).toFixed(1) + "x";
    const spdLbl = document.getElementById("spread-val");
    if (spdLbl) spdLbl.textContent = "+" + parseInt(spd, 10) + "bp";

    updateTabHeaders();
    filterAndRender(null);

    if (expandedIssuerId) {
      const row = document.getElementById("expand-" + expandedIssuerId);
      if (row) {
        row.style.display = "table-row";
        row.classList.add("is-open");
        syncExpandBoxWidths();
      }
    }
    if (window.CEMBIHeader && typeof window.CEMBIHeader.refreshCrumbs === "function") {
      window.CEMBIHeader.refreshCrumbs();
    }
  }

  function updateTabHeaders() {
    const tc = document.getElementById("tab-corp");
    const tb = document.getElementById("tab-bank");
    if (tc) tc.classList.toggle("active", currentView === "corp");
    if (tb) tb.classList.toggle("active", currentView === "bank");
    document.querySelectorAll(".th-corp").forEach((el) => {
      el.style.display = currentView === "corp" ? "" : "none";
    });
    document.querySelectorAll(".th-bank").forEach((el) => {
      el.style.display = currentView === "bank" ? "" : "none";
    });
  }

  // ----------------- SCREENER INIT & FILTERS -----------------
  function initScreener() {
    updateKPIs();
    populateDropdowns();
    attachResizeSync();

    const newsBadge = document.getElementById("nav-news-badge");
    const newsLink = document.getElementById("nav-news-link");
    if (newsBadge) {
      const cnt = Array.isArray(window.CREDIT_NEWS_DATA) ? window.CREDIT_NEWS_DATA.length : 0;
      newsBadge.textContent = cnt + " sourced";
      if (newsLink) newsLink.style.display = cnt > 0 ? "inline-flex" : "none";
    }

    document.getElementById("search-input")?.addEventListener("input", () => filterAndRender("replace"));
    document.getElementById("sector-select")?.addEventListener("change", () => filterAndRender("push"));
    document.getElementById("country-select")?.addEventListener("change", () => filterAndRender("push"));
    document.getElementById("region-select")?.addEventListener("change", () => filterAndRender("push"));
    document.getElementById("rating-select")?.addEventListener("change", () => filterAndRender("push"));

    document.getElementById("max-leverage")?.addEventListener("input", (e) => {
      const lbl = document.getElementById("leverage-val");
      if (lbl) lbl.textContent = parseFloat(e.target.value).toFixed(1) + "x";
      filterAndRender("replace");
    });

    document.getElementById("min-spread")?.addEventListener("input", (e) => {
      const lbl = document.getElementById("spread-val");
      if (lbl) lbl.textContent = "+" + e.target.value + "bp";
      filterAndRender("replace");
    });

    window.addEventListener("popstate", applyStateFromUrl);
    applyStateFromUrl();
    hasRenderedInitial = true;
  }

  function updateKPIs() {
    const issuers = getAllIssuers();
    const total = issuers.length;
    const nCorp = issuers.filter((i) => F.issuerType(i) === "corp").length;
    const nBank = total - nCorp;

    const spreads = issuers.map((i) => i.metadata && i.metadata.spread_bp).filter((v) => v != null && !Number.isNaN(Number(v))).map(Number).sort((a, b) => a - b);
    const ytms = issuers.map((i) => i.metadata && i.metadata.ytm).filter((v) => v != null && !Number.isNaN(Number(v))).map(Number).sort((a, b) => a - b);

    const medSpread = spreads.length ? Math.round(spreads[Math.floor(spreads.length / 2)]) : null;
    const medYtm = ytms.length ? ytms[Math.floor(ytms.length / 2)].toFixed(2) : null;
    const distressed = issuers.filter((i) => i.metadata && i.metadata.spread_bp != null && Number(i.metadata.spread_bp) >= 600).length;

    const kpiTotal = document.getElementById("kpi-total");
    const kpiSub = document.getElementById("kpi-total-sub");
    const headerSub = document.getElementById("header-universe-sub");
    if (kpiTotal) kpiTotal.textContent = total;
    if (kpiSub) kpiSub.textContent = `${nCorp} Corporates | ${nBank} Banks`;
    if (headerSub) headerSub.textContent = `${total} CEEMEA & EM Issuers (${nCorp} Corporates | ${nBank} Banks)`;

    const kpiYtm = document.getElementById("kpi-ytm");
    const kpiSpd = document.getElementById("kpi-spread");
    const kpiDis = document.getElementById("kpi-distress");
    if (kpiYtm) kpiYtm.textContent = medYtm != null ? medYtm + "%" : "n/a";
    if (kpiSpd) kpiSpd.textContent = medSpread != null ? "+" + medSpread + " bp" : "n/a";
    if (kpiDis) kpiDis.textContent = total ? `${distressed} Issuers (${Math.round((distressed / total) * 100)}%)` : "0";

    const tc = document.getElementById("tab-corp");
    const tb = document.getElementById("tab-bank");
    if (tc) tc.textContent = `Corporates (${nCorp})`;
    if (tb) tb.textContent = `Banks (${nBank})`;
  }

  function populateDropdowns() {
    const issuers = getAllIssuers();
    const regions = [...new Set(issuers.map((i) => i.metadata && i.metadata.region).filter(Boolean))].sort();
    const sectors = [...new Set(issuers.map((i) => i.metadata && i.metadata.sector).filter(Boolean))].sort();
    const countries = [...new Set(issuers.map((i) => i.metadata && i.metadata.country).filter(Boolean))].sort();

    const fill = (id, values) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      while (sel.options.length > 1) sel.remove(1);
      values.forEach((v) => {
        const opt = document.createElement("option");
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      });
    };
    fill("region-select", regions);
    fill("sector-select", sectors);
    fill("country-select", countries);
  }

  window.switchTab = function (tab) {
    const target = tab === "bank" ? "bank" : "corp";
    if (hasRenderedInitial && currentView === target) return;
    currentView = target;
    expandedIssuerId = null;
    updateTabHeaders();
    filterAndRender("push");
  };

  window.resetFilters = function () {
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("search-input", "");
    setVal("sector-select", "");
    setVal("region-select", "");
    setVal("country-select", "");
    setVal("rating-select", "");
    setVal("max-leverage", String(DEFAULT_MAX_LEV));
    setVal("min-spread", "0");
    const levLbl = document.getElementById("leverage-val");
    if (levLbl) levLbl.textContent = DEFAULT_MAX_LEV.toFixed(1) + "x";
    const spdLbl = document.getElementById("spread-val");
    if (spdLbl) spdLbl.textContent = "+0bp";
    expandedIssuerId = null;
    filterAndRender("push");
  };

  function filterAndRender(historyMode) {
    const issuers = getAllIssuers();
    const q = (document.getElementById("search-input")?.value || "").trim().toLowerCase();
    const sec = document.getElementById("sector-select")?.value || "";
    const ctry = document.getElementById("country-select")?.value || "";
    const reg = document.getElementById("region-select")?.value || "";
    const rat = document.getElementById("rating-select")?.value || "";
    const maxLev = parseFloat(document.getElementById("max-leverage")?.value || String(DEFAULT_MAX_LEV));
    const minSpread = parseInt(document.getElementById("min-spread")?.value || "0", 10);

    filteredIssuers = issuers.filter((item) => {
      const m = (item && item.metadata) || {};
      if (F.issuerType(m) !== currentView) return false;

      if (q) {
        const hay = `${m.name || ""} ${m.ticker || ""} ${m.benchmark_bond || ""} ${m.country || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (sec && m.sector !== sec) return false;
      if (ctry && m.country !== ctry) return false;
      if (reg && m.region !== reg) return false;
      if (rat && !(m.rating || "").toUpperCase().includes(rat.toUpperCase())) return false;
      if (minSpread > 0 && (m.spread_bp == null || Number(m.spread_bp) < minSpread)) return false;

      if (currentView === "corp" && maxLev < DEFAULT_MAX_LEV) {
        const rep = F.latestReportedRow(item);
        const lev = pickMetric(rep, "net_leverage").val;
        if (lev != null && Number(lev) > maxLev) return false;
      }
      return true;
    });

    sortData();
    renderTable();
    syncUrl(historyMode);
  }
  window.applyFilters = () => filterAndRender("replace");

  window.sortTable = function (col) {
    if (sortCol === col) {
      sortAsc = !sortAsc;
    } else {
      sortCol = col;
      sortAsc = (col === "ticker" || col === "name" || col === "country" || col === "sector" || col === "rating");
    }
    sortData();
    renderTable();
    syncUrl("push");
  };

  function getSortVal(item, col) {
    const m = (item && item.metadata) || {};
    if (col in m) {
      const v = m[col];
      return (v === null || v === undefined || v === "") ? null : v;
    }
    const rep = F.latestReportedRow(item);
    if (col === "ebitda") {
      const ebP = pickMetric(rep, "calculated_ebitda");
      const picked = ebP.val != null ? ebP : pickMetric(rep, "ebitda");
      if (picked.val === null || picked.val === undefined || picked.val === "") return null;
      const num = Number(picked.val);
      return Number.isNaN(num) ? picked.val : num;
    }
    const picked = pickMetric(rep, col);
    return (picked.val === null || picked.val === undefined || picked.val === "") ? null : picked.val;
  }

  function sortData() {
    filteredIssuers.sort((a, b) => {
      const vA = getSortVal(a, sortCol);
      const vB = getSortVal(b, sortCol);
      if (vA === null && vB === null) return 0;
      if (vA === null) return 1;
      if (vB === null) return -1;
      if (typeof vA === "string" || typeof vB === "string") {
        const cmp = String(vA).localeCompare(String(vB));
        return sortAsc ? cmp : -cmp;
      }
      if (vA < vB) return sortAsc ? -1 : 1;
      if (vA > vB) return sortAsc ? 1 : -1;
      return 0;
    });
  }

  window.toggleRowExpand = function (id, skipPush) {
    const row = document.getElementById("expand-" + id);
    if (!row) return;
    const isCurrentlyOpen = row.style.display === "table-row";

    document.querySelectorAll(".expand-row").forEach((r) => {
      r.style.display = "none";
      r.classList.remove("is-open");
    });

    if (!isCurrentlyOpen) {
      row.style.display = "table-row";
      row.classList.add("is-open");
      expandedIssuerId = id;
      syncExpandBoxWidths();
    } else {
      expandedIssuerId = null;
    }

    if (!skipPush) syncUrl("push");
  };

  window.switchDrawerTab = function (id, tabName) {
    const container = document.getElementById("expand-" + id);
    if (!container) return;
    container.querySelectorAll(".drawer-nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
    });
    container.querySelectorAll(".drawer-pane").forEach((pane) => {
      pane.classList.toggle("active", pane.getAttribute("data-pane") === tabName);
    });
    syncExpandBoxWidths();
  };

  // ----------------- SOURCED DATA HELPERS -----------------
  function sourcedHistory(item) {
    const own = (item && item.market_history) || [];
    const t = item && item.metadata ? item.metadata.ticker : null;
    const ext = (window.CREDIT_HISTORY_DATA && t && window.CREDIT_HISTORY_DATA[t])
      ? (window.CREDIT_HISTORY_DATA[t].snapshots || [])
      : [];
    return own.concat(ext).filter((h) => h && h.source && h.date);
  }
  window.sourcedHistory = sourcedHistory;

  function recPx(rec, field) {
    const v = rec ? rec[field] : null;
    return (v == null || v === "" || Number.isNaN(Number(v))) ? "n/a" : "$" + Number(v).toFixed(2);
  }

  function provenanceBadge(item) {
    const m = (item && item.metadata) || {};
    const fin = (item && item.financials_multi_year) || [];
    const sourced = fin.some((f) => f && f.source && /audited|annual report|filing|financial statements|cognitive credit|kap|brsa|ifrs|sec|results/i.test(f.source));
    const cc = (m.model_file || "").toLowerCase().includes("cognitive")
      || Boolean(m.cognitive_credit)
      || (sourced && /cognitive credit/i.test(fin.map((f) => f && f.source || "").join(" ")));

    let label, title, bg, border, color;
    if (cc) {
      label = "CC";
      title = "Cognitive Credit workbook ingested; formulas retained";
      bg = "#ecfdf5"; border = "#a7f3d0"; color = "#047857";
    } else if (sourced) {
      const firstSrc = (fin.find((f) => f && f.source) || {}).source || "Audited filings";
      label = "Filings";
      title = "Financials rebuilt from filings: " + firstSrc;
      bg = "#ecfdf5"; border = "#a7f3d0"; color = "#047857";
    } else {
      label = "Legacy";
      title = "Legacy desk record (" + (m.last_updated || "undated") + "): awaiting filing verification";
      bg = "#fffbeb"; border = "#fde68a"; color = "#b45309";
    }
    return `<span class="badge" title="${F.escapeHtml(title)}" style="font-size:9.5px; padding:1px 5px; margin-left:5px; background:${bg}; border:1px solid ${border}; color:${color};">${label}</span>`;
  }

  // ----------------- AUDIT METADATA FOR DRAWER FORMULA BAR -----------------
  function getDrawerCellInfo(item, metricKey, period) {
    const f = ((item && item.financials_multi_year) || []).find((x) => x && x.period === period) || {};
    const ccy = f.currency || (item && item.metadata && item.metadata.financials_currency) || "";
    const cleanMetric = metricKey.replace(/_/g, " ").toUpperCase();
    const srcText = f.source || "Company Disclosure";

    if (metricKey === "fcf") {
      const chk = (f.fcf_bridge && f.fcf_bridge.formula_check)
        || `EBITDA (${F.formatMoney(f.calculated_ebitda ?? f.ebitda, ccy)}) - Capex (${F.formatOutflow(f.capex, ccy)}) - Interest (${F.formatOutflow(f.cash_interest, ccy)}) - ΔNWC - Tax = ${F.formatMoney(f.fcf, ccy)}`;
      return {
        coord: period,
        metricTitle: "FREE CASH FLOW (FCF)",
        badgeType: "waterfall",
        badgeText: "📐 FCF Identity",
        formula: chk,
        drivers: f.fcf_bridge ? `EBITDA: ${F.formatMoney(f.fcf_bridge.calculated_ebitda, ccy)} | Capex: ${F.formatOutflow(f.fcf_bridge.capex, ccy)} | Int: ${F.formatOutflow(f.fcf_bridge.cash_interest, ccy)} | ΔNWC: ${F.formatMoney(f.fcf_bridge.change_in_working_capital, ccy)} | Tax: ${F.formatOutflow(f.fcf_bridge.tax, ccy)}` : "",
        commentary: srcText
      };
    }
    const val = metricKey === "calculated_ebitda"
      ? (f.calculated_ebitda != null ? f.calculated_ebitda : f.ebitda)
      : f[metricKey];
    const metricTitle = metricKey === "calculated_ebitda" ? "CALCULATED EBITDA" : cleanMetric;
    const valStr = /margin|pct|roe|nim|cir|npl|car/i.test(metricKey)
      ? F.formatPct(val)
      : (/leverage|coverage/i.test(metricKey) ? F.formatRatio(val) : F.formatMoney(val, ccy));
    return {
      coord: period,
      metricTitle: metricTitle,
      badgeType: f.is_audited ? "ops" : "guidance",
      badgeText: f.is_audited ? "📑 Audited" : (String(period).endsWith("E") ? "🎯 Forecast" : "📄 Interim"),
      formula: `${metricTitle} (${period}) = ${valStr} — Source: ${srcText}`,
      drivers: f.observations && typeof f.observations === "object"
        ? (f.observations.notes || f.observations[metricKey] || (metricKey === "calculated_ebitda" ? f.observations.ebitda : "") || "")
        : (typeof f.observations === "string" ? f.observations : ""),
      commentary: srcText
    };
  }

  window.handleDrawerCellClick = function (issuerId, period, metricKey, element, event) {
    if (event) event.stopPropagation();
    const item = getAllIssuers().find((i) => i && i.metadata && i.metadata.id === issuerId);
    if (!item) return;

    const info = getDrawerCellInfo(item, metricKey, period);
    const coordElem = document.getElementById(`drawer-fx-coord-${issuerId}`);
    const textElem = document.getElementById(`drawer-fx-text-${issuerId}`);
    const badgeElem = document.getElementById(`drawer-fx-badge-${issuerId}`);
    if (coordElem) coordElem.textContent = `${info.coord} : ${info.metricTitle}`;
    if (textElem) textElem.textContent = info.formula;
    if (badgeElem) badgeElem.innerHTML = `<span class="badge badge-${info.badgeType}">${F.escapeHtml(info.badgeText)}</span>`;

    // Also update compact popover if present
    const popover = document.getElementById("cell-comment-popover");
    if (popover && element) {
      document.querySelectorAll(".grid-cell.cell-selected").forEach((c) => c.classList.remove("cell-selected"));
      element.classList.add("cell-selected");

      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt("popover-coord-badge", `${item.metadata.ticker || issuerId} · ${period}`);
      setTxt("popover-cell-title", info.metricTitle);
      const mb = document.getElementById("popover-methodology-badge");
      if (mb) { mb.className = `badge badge-${info.badgeType}`; mb.textContent = info.badgeText; }
      setTxt("popover-formula-box", info.formula);

      const drvBox = document.getElementById("popover-drivers-box");
      if (drvBox) {
        if (info.drivers) { drvBox.style.display = "block"; setTxt("popover-drivers-text", info.drivers); }
        else drvBox.style.display = "none";
      }
      const deskBox = document.getElementById("popover-desk-box");
      if (deskBox) {
        if (info.commentary) { deskBox.style.display = "block"; setTxt("popover-desk-text", info.commentary); }
        else deskBox.style.display = "none";
      }
      const dilBox = document.getElementById("popover-diligence-box");
      if (dilBox) dilBox.style.display = "none";

      activePopoverCell = { ticker: item.metadata.ticker || issuerId, metricKey, period, element };
      const storedNotes = getStoredNotes(activePopoverCell.ticker);
      const ta = document.getElementById("popover-user-note");
      if (ta) ta.value = storedNotes[`${metricKey}_${period}`] || "";

      const rect = element.getBoundingClientRect();
      popover.style.display = "block";
      popover.classList.add("active");
      const popH = popover.offsetHeight || 420;
      const popW = popover.offsetWidth || Math.min(360, window.innerWidth - 24);
      const maxTop = Math.max(12, window.innerHeight - popH - 12);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      let topPos;
      if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
        topPos = Math.max(12, Math.min(rect.bottom + 8, maxTop));
      } else {
        topPos = Math.max(12, Math.min(rect.top - popH - 8, maxTop));
      }
      const maxLeft = Math.max(12, window.innerWidth - popW - 12);
      const leftPos = Math.max(12, Math.min(rect.left - 30, maxLeft));
      popover.style.top = topPos + "px";
      popover.style.left = leftPos + "px";
    }
  };

  let activePopoverCell = null;

  function getStoredHighlights(ticker) {
    try { return JSON.parse(localStorage.getItem("cembicredit_highlights_" + ticker) || "{}"); } catch (e) { return {}; }
  }
  function setStoredHighlight(ticker, cellKey, cls) {
    try {
      const m = getStoredHighlights(ticker);
      if (!cls) delete m[cellKey]; else m[cellKey] = cls;
      localStorage.setItem("cembicredit_highlights_" + ticker, JSON.stringify(m));
    } catch (e) {}
  }
  function getStoredNotes(ticker) {
    try { return JSON.parse(localStorage.getItem("cembicredit_notes_" + ticker) || "{}"); } catch (e) { return {}; }
  }
  function setStoredNote(ticker, cellKey, txt) {
    try {
      const m = getStoredNotes(ticker);
      if (!txt || !txt.trim()) delete m[cellKey]; else m[cellKey] = txt.trim();
      localStorage.setItem("cembicredit_notes_" + ticker, JSON.stringify(m));
    } catch (e) {}
  }

  window.closeCellComment = function () {
    const popover = document.getElementById("cell-comment-popover");
    if (popover) {
      popover.classList.remove("active");
      popover.style.display = "none";
    }
    document.querySelectorAll(".grid-cell.cell-selected").forEach((c) => c.classList.remove("cell-selected"));
    activePopoverCell = null;
  };

  window.saveCurrentCellNote = function () {
    if (!activePopoverCell) return;
    const { ticker, metricKey, period, element } = activePopoverCell;
    const text = document.getElementById("popover-user-note")?.value || "";
    setStoredNote(ticker, `${metricKey}_${period}`, text);
    if (element) element.classList.toggle("cell-has-user-note", Boolean(text.trim()));
    window.closeCellComment();
  };

  window.toggleCurrentCellHighlight = function () {
    if (!activePopoverCell) return;
    const { ticker, metricKey, period, element } = activePopoverCell;
    const key = `${metricKey}_${period}`;
    const stored = getStoredHighlights(ticker);
    if (stored[key]) {
      setStoredHighlight(ticker, key, null);
      if (element) element.classList.remove("cell-hl-gold");
    } else {
      setStoredHighlight(ticker, key, "cell-hl-gold");
      if (element) element.classList.add("cell-hl-gold");
    }
    window.closeCellComment();
  };

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") window.closeCellComment();
  });

  // ----------------- RENDER TABLE & DRAWER -----------------
  function renderTable() {
    const tbody = document.getElementById("issuers-tbody");
    if (!tbody) return;
    tbody.innerHTML = "";

    const issuers = getAllIssuers();
    const inView = issuers.filter((i) => F.issuerType(i) === currentView);
    const totalIssuers = inView.length;
    const hidden = totalIssuers - filteredIssuers.length;
    const label = currentView === "bank" ? "banks" : "corporates";

    const matchEl = document.getElementById("match-count");
    if (matchEl) {
      matchEl.textContent = `Showing ${filteredIssuers.length} of ${totalIssuers} ${label}` + (hidden > 0 ? ` (${hidden} hidden by active filters)` : "");
    }

    if (filteredIssuers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="20" style="text-align:center; padding:28px; color:var(--text-muted);">No ${label} match your current filters. <button type="button" class="btn-action" onclick="resetFilters()" style="margin-left:8px;">Reset filters</button></td></tr>`;
      return;
    }

    filteredIssuers.forEach((item) => {
      try {
        const m = item.metadata || {};
        const rep = F.latestReportedRow(item);
        const fPrimary = rep.primary || {};
        const fFwd = nextForecastRow(item) || {};
        const rec = item.recovery_analysis || {};
        const supp = item.supplementary_data || {};

        const tr = document.createElement("tr");
        tr.style.cursor = "pointer";
        tr.onclick = (e) => {
          if (!e.target.closest("a") && !e.target.closest("button")) {
            window.toggleRowExpand(m.id);
          }
        };

        const ratingBadge = getRatingBadgeClass(m.rating, m.spread_bp);
        const pxTxt = m.price != null ? "$" + Number(m.price).toFixed(2) : "n/a";
        const ytmTxt = m.ytm != null ? Number(m.ytm).toFixed(2) + "%" : "n/a";
        const spdTxt = m.spread_bp != null ? "+" + m.spread_bp : "n/a";

        const allNews = Array.isArray(window.CREDIT_NEWS_DATA) ? window.CREDIT_NEWS_DATA : [];
        const tNews = allNews.filter((n) => n.ticker === m.ticker || (n.impacted_issuers && n.impacted_issuers.includes(m.ticker)));
        const newsBadgeHtml = tNews.length > 0
          ? `<span class="badge badge-sector" style="font-size:9px; padding:1px 5px; margin-left:5px; cursor:pointer;" onclick="event.stopPropagation(); openNewsModalForIssuer('${F.escapeHtml(m.ticker)}')" title="${tNews.length} Sourced Catalysts">📰 ${tNews.length}</span>`
          : "";

        let html = `
          <td><strong>${F.escapeHtml(m.ticker || m.id)}</strong></td>
          <td class="col-issuer">
            <a href="company.html?id=${encodeURIComponent(m.id)}" style="font-weight:700; color:var(--accent-navy);">${F.escapeHtml(m.name || m.id)}</a>${provenanceBadge(item)}${newsBadgeHtml}
          </td>
          <td class="col-country">${F.escapeHtml(m.country || "n/a")}</td>
          <td class="col-sector"><span class="badge badge-sector">${F.escapeHtml(m.sector || "n/a")}</span></td>
          <td class="col-rating"><span class="badge ${ratingBadge}">${F.escapeHtml(m.rating || "NR")}</span></td>
          <td class="col-bond">${F.escapeHtml(m.benchmark_bond || "n/a")}</td>
          <td class="num">${pxTxt}</td>
          <td class="num"><strong>${ytmTxt}</strong></td>
          <td class="num"><strong>${spdTxt}</strong></td>
        `;

        if (currentView === "corp") {
          const revP = pickMetric(rep, "revenue");
          const ebP = pickMetric(rep, "calculated_ebitda");
          const ebFallbackP = ebP.val != null ? ebP : pickMetric(rep, "ebitda");
          const marP = pickMetric(rep, "ebitda_margin_pct");
          const nlP = pickMetric(rep, "net_leverage");
          const covP = pickMetric(rep, "interest_coverage");
          const periodBadge = rep.period
            ? (rep.interimPeriod && rep.interimPeriod !== rep.period ? `${rep.period} / ${rep.interimPeriod}` : rep.period)
            : "n/a";

          html += `
            <td style="text-align:center;"><span class="badge badge-sector" style="font-size:10px;">${F.escapeHtml(periodBadge)}</span></td>
            <td class="num" title="${F.escapeHtml(revP.period || "")}">${F.formatMoney(revP.val, revP.currency, 1, "M")}</td>
            <td class="num" title="${F.escapeHtml(ebFallbackP.period || "")}">${F.formatMoney(ebFallbackP.val, ebFallbackP.currency, 1, "M")}</td>
            <td class="num">${F.formatPct(marP.val, 1)}</td>
            <td class="num"><strong>${F.formatRatio(nlP.val, 2)}</strong></td>
            <td class="num">${F.formatRatio(fFwd.net_leverage, 2)}</td>
            <td class="num">${F.formatRatio(covP.val, 2)}</td>
            <td class="num">${recPx(rec, "distressed_floor_px")}</td>
            <td class="num">${recPx(rec, "base_case_px")}</td>
          `;
        } else {
          const astP = pickMetric(rep, "assets");
          const loanP = pickMetric(rep, "loans");
          const depP = pickMetric(rep, "deposits");
          const niiP = pickMetric(rep, "nii");
          const nimP = pickMetric(rep, "nim_pct");
          const cirP = pickMetric(rep, "cir_pct");
          const roeP = pickMetric(rep, "roe_pct");
          const nplP = pickMetric(rep, "npl_pct");
          const carP = pickMetric(rep, "car_pct");
          const periodBadge = rep.period
            ? (rep.interimPeriod && rep.interimPeriod !== rep.period ? `${rep.period} / ${rep.interimPeriod}` : rep.period)
            : "n/a";

          html += `
            <td style="text-align:center;"><span class="badge badge-sector" style="font-size:10px;">${F.escapeHtml(periodBadge)}</span></td>
            <td class="num" title="${F.escapeHtml(astP.period || "")}">${F.formatMoney(astP.val, astP.currency, 1, "M")}</td>
            <td class="num" title="${F.escapeHtml(loanP.period || "")}">${F.formatMoney(loanP.val, loanP.currency, 1, "M")}</td>
            <td class="num" title="${F.escapeHtml(depP.period || "")}">${F.formatMoney(depP.val, depP.currency, 1, "M")}</td>
            <td class="num" title="${F.escapeHtml(niiP.period || "")}">${F.formatMoney(niiP.val, niiP.currency, 1, "M")}</td>
            <td class="num"><strong>${F.formatPct(nimP.val, 2)}</strong></td>
            <td class="num">${F.formatPct(cirP.val, 1)}</td>
            <td class="num">${F.formatPct(roeP.val, 1)}</td>
            <td class="num">${F.formatPct(nplP.val, 1)}</td>
            <td class="num">${F.formatPct(carP.val, 1)}</td>
          `;
        }

        const dlUrl = F.modelDownloadUrl(item);
        html += `
          <td style="text-align:center; white-space:nowrap;">
            <a class="btn-action" href="company.html?id=${encodeURIComponent(m.id)}" title="Open Dedicated Company Summary" style="font-size:11px; padding:3px 9px; font-weight:700; color:var(--accent-navy); border-color:#cbd5e1;">
              Summary →
            </a>
            ${dlUrl ? `<a class="btn-action" href="${F.escapeHtml(dlUrl)}" download title="Download Verified Excel Model (.xlsx)" style="font-size:11px; padding:3px 8px; margin-left:4px; background:#ecfdf5; border-color:#a7f3d0; color:#047857;">📥 .xlsx</a>` : ""}
          </td>
        `;

        tr.innerHTML = html;
        tbody.appendChild(tr);

        // ---------------- EXPAND ROW: INSTITUTIONAL DOSSIER DRAWER ----------------
        const expandTr = document.createElement("tr");
        expandTr.id = "expand-" + m.id;
        expandTr.className = "expand-row";
        expandTr.style.display = "none";

        expandTr.innerHTML = buildDrawerHtml(item, m, rep, fPrimary, rec, supp, ratingBadge, pxTxt, ytmTxt, spdTxt, dlUrl);
        tbody.appendChild(expandTr);
      } catch (e) {
        console.error("screener: row render failed for", item && item.metadata && item.metadata.ticker, e);
        const errTr = document.createElement("tr");
        errTr.innerHTML = `<td colspan="20" style="color:#b91c1c; font-size:11px;">${F.escapeHtml((item && item.metadata && item.metadata.ticker) || "?")}: record incomplete (${F.escapeHtml(e && e.message)})</td>`;
        tbody.appendChild(errTr);
      }
    });
  }

  function buildDrawerHtml(item, m, rep, fPrimary, rec, supp, ratingBadge, pxTxt, ytmTxt, spdTxt, dlUrl) {
    const isBank = F.issuerType(m) === "bank";
    const isUkrRail = m.id === "ukr_rail";
    const finRows = Array.isArray(item.financials_multi_year) ? item.financials_multi_year : [];
    const notionHref = F.notionUrl(m.notion_id);
    const hist = sourcedHistory(item);
    const defaultCcy = rep.currency || m.financials_currency || "";
    const uniqueCcys = [...new Set(finRows.map((r) => r && r.currency).filter(Boolean))];
    const ccyHeaderSuffix = uniqueCcys.length === 1 ? `(${uniqueCcys[0]} M)` : "(Ccy M)";

    let histBadge = `<span style="font-size:10px; padding:2px 6px; border-radius:3px; border:1px solid #cbd5e1; color:#475569; margin-left:4px;">history: none sourced</span>`;
    if (hist.length >= 2) {
      const latest = hist[hist.length - 1].spread_bp;
      const prior90d = hist[Math.max(0, hist.length - 2)].spread_bp;
      const prior1y = hist[Math.max(0, hist.length - 4)].spread_bp;
      const d90 = latest - prior90d;
      const d1y = latest - prior1y;
      const col90 = d90 <= 0 ? "#15803d" : "#dc2626";
      const col1y = d1y <= 0 ? "#15803d" : "#dc2626";
      histBadge = `<span style="font-size:10px; padding:2px 6px; border-radius:3px; background:#f1f5f9; border:1px solid #cbd5e1; color:#334155; margin-left:4px;">90d: <strong style="color:${col90};">${d90 > 0 ? "+" : ""}${d90}bp</strong> | 1Y: <strong style="color:${col1y};">${d1y > 0 ? "+" : ""}${d1y}bp</strong></span>`;
    }

    const sandboxBtn = m.id === "zorlu"
      ? `<a href="zoren_calculator.html" class="btn-action" style="background:#fff1f2; border:1px solid #fecdd3; color:#be123c; font-weight:700;">⚡ ZOREN Sandbox</a>`
      : (m.id === "braskem"
        ? `<a href="braskem_calculator.html" class="btn-action" style="background:#fff1f2; border:1px solid #fecdd3; color:#be123c; font-weight:700;">🔨 BRASKM Sandbox</a>`
        : (m.id === "aragvi"
          ? `<a href="aragvi_calculator.html" class="btn-action" style="background:#fff1f2; border:1px solid #fecdd3; color:#be123c; font-weight:700;">🌻 ARAGVI Sandbox</a>`
          : (m.spread_bp != null && Number(m.spread_bp) >= 500
            ? `<a href="restructuring.html#${encodeURIComponent(m.ticker || m.id)}" class="btn-action" style="background:#fff1f2; border:1px solid #fecdd3; color:#be123c; font-weight:700;">⚖️ Restructuring Hub</a>`
            : "")));

    const ccHref = m.cognitive_credit_url || (m.cognitive_credit_id ? `https://app.cognitivecredit.com/company/${encodeURIComponent(m.cognitive_credit_id)}/description` : null);

    // Observations rows (supports string, {notes}, or {revenue, ebitda, ...})
    const obsRowsHtml = finRows.length ? finRows.map((f) => {
      const obs = f.observations;
      let revObs = "n/a", ebObs = "n/a", capObs = "n/a", fcfObs = "n/a", nlObs = "n/a";
      if (typeof obs === "string" && obs.trim()) {
        revObs = obs.trim();
      } else if (obs && typeof obs === "object") {
        if (obs.notes && !obs.revenue && !obs.ebitda && !obs.fcf) {
          revObs = obs.notes;
        } else {
          revObs = obs.revenue || obs.notes || "n/a";
          ebObs = obs.ebitda || "n/a";
          capObs = obs.capex || "n/a";
          fcfObs = obs.fcf || "n/a";
          nlObs = obs.net_leverage || "n/a";
        }
      }
      return `
        <tr>
          <td><strong style="color:var(--accent-navy);">${F.escapeHtml(f.period)}</strong></td>
          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(revObs)}</td>
          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(ebObs)}</td>
          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(capObs)}</td>
          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(fcfObs)}</td>
          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(nlObs)}</td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="6" style="text-align:center; color:var(--text-dim);">No period observations recorded.</td></tr>`;

    // Financials rows
    const finTableRowsHtml = finRows.length ? finRows.map((f) => {
      const rCcy = f.currency || defaultCcy;
      const statusTxt = f.is_audited ? "Audited IFRS" : (/E$/i.test(String(f.period || "")) ? "Forecast" : "Reported Interim");
      const statusStyle = f.is_audited
        ? "background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;"
        : (/E$/i.test(String(f.period || "")) ? "background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;" : "background:#fffbeb; color:#b45309; border:1px solid #fde68a;");

      if (!isBank) {
        const ebitdaVal = f.calculated_ebitda != null ? f.calculated_ebitda : f.ebitda;
        const ebitdaKey = f.calculated_ebitda != null ? "calculated_ebitda" : "ebitda";
        const fcfVal = f.fcf;
        const fcfColor = fcfVal == null ? "var(--text-main)" : (Number(fcfVal) >= 0 ? "#15803d" : "#dc2626");
        const nlColor = (f.net_leverage != null && Number(f.net_leverage) > 4.5) ? "#dc2626" : "var(--text-main)";
        return `
          <tr>
            <td><strong>${F.escapeHtml(f.period)}</strong></td>
            <td><span class="badge" style="font-size:10px; ${statusStyle}">${statusTxt}</span></td>
            <td><span class="badge flag-badge-neutral" style="font-size:10px;">${F.escapeHtml(rCcy || "n/a")}</span></td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'revenue', this, event)">${F.formatMoney(f.revenue, rCcy, 1, "M")}</td>
            <td class="num grid-cell" style="color:var(--accent-gold); font-weight:600;" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', '${ebitdaKey}', this, event)">${F.formatMoney(ebitdaVal, rCcy, 1, "M")}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'ebitda_margin_pct', this, event)">${F.formatPct(f.ebitda_margin_pct, 1)}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'cfo', this, event)">${F.formatMoney(f.cfo, rCcy, 1, "M")}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'capex', this, event)">${F.formatOutflow(f.capex, rCcy, 1, "M")}</td>
            <td class="num grid-cell" style="color:${fcfColor}; font-weight:600;" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'fcf', this, event)">${F.formatMoney(fcfVal, rCcy, 1, "M")}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'cash', this, event)">${F.formatMoney(f.cash, rCcy, 1, "M")}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'gross_debt', this, event)">${F.formatMoney(f.gross_debt, rCcy, 1, "M")}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'net_debt', this, event)">${F.formatMoney(f.net_debt, rCcy, 1, "M")}</td>
            <td class="num grid-cell" style="font-weight:700; color:${nlColor};" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'net_leverage', this, event)">${F.formatRatio(f.net_leverage, 2)}</td>
            <td class="num grid-cell" onclick="handleDrawerCellClick('${F.escapeHtml(m.id)}', '${F.escapeHtml(f.period)}', 'interest_coverage', this, event)">${F.formatRatio(f.interest_coverage, 2)}</td>
          </tr>
        `;
      }
      return `
        <tr>
          <td><strong>${F.escapeHtml(f.period)}</strong></td>
          <td><span class="badge" style="font-size:10px; ${statusStyle}">${statusTxt}</span></td>
          <td><span class="badge flag-badge-neutral" style="font-size:10px;">${F.escapeHtml(rCcy || "n/a")}</span></td>
          <td class="num">${F.formatMoney(f.assets, rCcy, 1, "M")}</td>
          <td class="num">${F.formatMoney(f.loans, rCcy, 1, "M")}</td>
          <td class="num">${F.formatMoney(f.deposits, rCcy, 1, "M")}</td>
          <td class="num">${F.formatMoney(f.nii, rCcy, 1, "M")}</td>
          <td class="num">${F.formatPct(f.nim_pct, 2)}</td>
          <td class="num">${F.formatPct(f.cir_pct, 1)}</td>
          <td class="num">${F.formatPct(f.roe_pct, 1)}</td>
          <td class="num">${F.formatPct(f.npl_pct, 1)}</td>
          <td class="num">${F.formatPct(f.car_pct, 1)}</td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="14" style="text-align:center; color:var(--text-dim);">No reported financial periods on record.</td></tr>`;

    // FCF Waterfall Bridge (strict zero-fallback)
    const fcfBridgeHtml = (!isBank && finRows.length) ? finRows.map((f) => {
      const rCcy = f.currency || defaultCcy;
      const br = f.fcf_bridge || {};
      const ebitda = f.calculated_ebitda != null ? f.calculated_ebitda : (br.calculated_ebitda != null ? br.calculated_ebitda : f.ebitda);
      const capex = f.capex != null ? f.capex : br.capex;
      const intExp = f.cash_interest != null ? f.cash_interest : br.cash_interest;
      const deltaWc = f.change_in_working_capital != null ? f.change_in_working_capital : br.change_in_working_capital;
      const tax = f.tax_expense != null ? f.tax_expense : br.tax;
      const fcf = f.fcf != null ? f.fcf : br.fcf;
      const conv = (f.fcf_conversion_pct != null)
        ? Number(f.fcf_conversion_pct).toFixed(1) + "%"
        : ((fcf != null && ebitda != null && Number(ebitda) > 0) ? ((Number(fcf) / Number(ebitda)) * 100).toFixed(1) + "%" : "n/a");
      const fcfColor = fcf == null ? "var(--text-main)" : (Number(fcf) >= 0 ? "#15803d" : "#dc2626");
      const wcStr = deltaWc == null ? "n/a" : (Number(deltaWc) > 0 ? F.formatOutflow(deltaWc, rCcy, 1, "M") : F.formatDelta(-Number(deltaWc), rCcy, 1, "M"));
      const wcColor = deltaWc == null ? "var(--text-muted)" : (Number(deltaWc) > 0 ? "#dc2626" : "#15803d");
      const obsObj = f.observations;
      const comm = (obsObj && typeof obsObj === "object" ? (obsObj.fcf || obsObj.notes) : (typeof obsObj === "string" ? obsObj : null))
        || f.source
        || "Not disclosed";

      return `
        <tr>
          <td><strong style="color:var(--accent-navy);">${F.escapeHtml(f.period)}</strong></td>
          <td class="num" style="color:#0369a1; font-weight:700;">${F.formatMoney(ebitda, rCcy, 1, "M")}</td>
          <td class="num" style="color:#dc2626;">${F.formatOutflow(capex, rCcy, 1, "M")}</td>
          <td class="num" style="color:#b45309;">${F.formatOutflow(intExp, rCcy, 1, "M")}</td>
          <td class="num" style="color:${wcColor};">${wcStr}</td>
          <td class="num" style="color:var(--text-muted);">${F.formatOutflow(tax, rCcy, 1, "M")}</td>
          <td class="num" style="background:#f8fafc; color:${fcfColor}; font-weight:800; font-size:12px;">${F.formatMoney(fcf, rCcy, 1, "M")}</td>
          <td class="num" style="font-weight:700; color:var(--text-main);">${conv}</td>
          <td style="color:var(--text-muted); font-size:11px; line-height:1.4; white-space:normal;">${F.escapeHtml(comm)}</td>
        </tr>
      `;
    }).join("") : "";

    // EBITDA Reconciliation (strict zero-fallback)
    const ebitdaReconHtml = (!isBank && finRows.length) ? finRows.map((f) => {
      const rCcy = f.currency || defaultCcy;
      const repEb = f.reported_ebitda != null ? f.reported_ebitda : null;
      const calcEb = f.calculated_ebitda != null ? f.calculated_ebitda : (f.ebitda != null ? f.ebitda : null);
      const rawVar = f.ebitda_reconciliation_variance != null
        ? f.ebitda_reconciliation_variance
        : (f.ebitda_reconciliation_variance_usd_m != null
          ? f.ebitda_reconciliation_variance_usd_m
          : (repEb != null && calcEb != null ? Number(repEb) - Number(calcEb) : null));
      const varPct = f.ebitda_reconciliation_variance_pct != null
        ? f.ebitda_reconciliation_variance_pct
        : (rawVar != null && calcEb != null && Number(calcEb) !== 0 ? (Number(rawVar) / Number(calcEb)) * 100 : null);

      let statusBadge = "flag-badge-neutral";
      let statusLabel = "Not disclosed";
      if (varPct != null) {
        const absP = Math.abs(Number(varPct));
        statusBadge = absP > 10 ? "badge-stress" : (absP > 2 ? "badge-hy" : "badge-ig");
        statusLabel = absP > 10 ? "Significant Divergence" : (absP > 2 ? "Material Add-backs" : "Reconciled");
      }
      const comment = f.ebitda_reconciliation_comment || (f.source ? `Source: ${f.source}` : "Not disclosed");

      return `
        <tr>
          <td><strong style="color:var(--accent-navy);">${F.escapeHtml(f.period)}</strong></td>
          <td class="num" style="color:var(--text-main); font-weight:700;">${F.formatMoney(repEb, rCcy, 1, "M")}</td>
          <td class="num" style="color:#0369a1; font-weight:700;">${F.formatMoney(calcEb, rCcy, 1, "M")}</td>
          <td class="num" style="color:var(--text-main); font-weight:600;">${F.formatDelta(rawVar, rCcy, 1, "M")}</td>
          <td class="num" style="color:var(--text-main); font-weight:600;">${varPct == null ? "n/a" : (Number(varPct) > 0 ? "+" : "") + Number(varPct).toFixed(1) + "%"}</td>
          <td style="text-align:center;"><span class="badge ${statusBadge}">${statusLabel}</span></td>
          <td style="color:var(--text-muted); font-size:11px; line-height:1.4; white-space:normal;">${F.escapeHtml(comment)}</td>
        </tr>
      `;
    }).join("") : "";

    // Capital Structure, RCF & Covenants (strict zero-fallback)
    const tranches = Array.isArray(item.capital_structure_tranches) ? item.capital_structure_tranches : [];
    const rcf = item.rcf_facility_liquidity || {};
    const cov = item.covenant_analysis || {};
    const grossDebtPick = pickMetric(rep, "gross_debt");

    const resolveTrancheAmount = (t) => {
      const trCcy = String(t.currency || "").trim().toUpperCase();
      if (trCcy === "EUR" && t.amount_outstanding_eur_m != null) return { val: t.amount_outstanding_eur_m, ccy: "EUR" };
      if (trCcy === "TRY" && t.reported_amount_try_m != null && t.amount_outstanding_usd_m == null) return { val: t.reported_amount_try_m, ccy: "TRY" };
      if (t.amount_outstanding_usd_m != null) return { val: t.amount_outstanding_usd_m, ccy: "USD" };
      if (t.outstanding_usd_m != null) return { val: t.outstanding_usd_m, ccy: "USD" };
      if (t.amount_usd_m != null) return { val: t.amount_usd_m, ccy: "USD" };
      if (t.amount_outstanding_eur_m != null) return { val: t.amount_outstanding_eur_m, ccy: "EUR" };
      if (t.amount_issued_eur_m != null) return { val: t.amount_issued_eur_m, ccy: "EUR" };
      if (t.amount_issued_usd_m != null) return { val: t.amount_issued_usd_m, ccy: "USD" };
      if (t.reported_amount_try_m != null) return { val: t.reported_amount_try_m, ccy: "TRY" };
      return { val: null, ccy: trCcy || defaultCcy || "USD" };
    };

    const tranchesHtml = tranches.length ? tranches.map((t) => {
      const amtPick = resolveTrancheAmount(t);
      const amtStr = amtPick.val != null ? F.formatMoney(amtPick.val, amtPick.ccy, 1, "M") : "n/a";
      const rawTrCcy = String(t.currency || defaultCcy || "USD").trim().toUpperCase();
      const isoMatch = rawTrCcy.match(/^([A-Z]{3})\b/);
      const pxCcy = (isoMatch && isoMatch[1] !== "MUL") ? isoMatch[1] : (defaultCcy || "USD");
      const pxVal = t.clean_price ?? t.price;
      const pxStr = pxVal != null ? F.formatMoney(pxVal, pxCcy, 2, "") : "n/a";
      const ytmStr = t.ytm != null ? F.formatPct(t.ytm, 2) : "n/a";
      const sen = String(t.seniority || "");
      const senClass = sen.includes("Secured") ? "badge-ig" : (sen.includes("Subordinated") ? "badge-stress" : "badge-hy");
      return `
        <tr>
          <td><strong>${F.escapeHtml(t.tranche_name || t.instrument || "n/a")}</strong></td>
          <td>${F.escapeHtml(t.instrument_type || t.type || "n/a")}</td>
          <td><span class="badge flag-badge-neutral" style="font-size:9.5px;">${F.escapeHtml(t.currency || "n/a")}</span></td>
          <td class="num" style="font-weight:700;">${F.escapeHtml(amtStr)}</td>
          <td class="num">${F.escapeHtml(t.coupon != null ? String(t.coupon) : "n/a")}</td>
          <td class="num" style="color:var(--accent-gold); font-weight:600;">${F.escapeHtml(pxStr)}</td>
          <td class="num">${F.escapeHtml(ytmStr)}</td>
          <td><span class="badge ${senClass}">${F.escapeHtml(t.seniority || "n/a")}</span></td>
          <td style="color:var(--text-dim); font-size:10.5px;">${F.escapeHtml(t.governing_law || "n/a")}</td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="9" style="text-align:center; color:var(--text-dim);">No tranche schedule disclosed on record.</td></tr>`;

    const hasRcf = rcf && (rcf.total_committed_capacity_usd_m != null || rcf.facility_name);
    const rcfCommitted = rcf.total_committed_capacity_usd_m;
    const rcfDrawn = rcf.drawn_amount_usd_m;
    const rcfUndrawn = rcf.undrawn_available_usd_m != null
      ? rcf.undrawn_available_usd_m
      : (rcfCommitted != null && rcfDrawn != null ? Number(rcfCommitted) - Number(rcfDrawn) : null);
    const rcfDrawnPct = (rcfCommitted && rcfDrawn != null && Number(rcfCommitted) > 0)
      ? Math.min(100, Math.max(0, Math.round((Number(rcfDrawn) / Number(rcfCommitted)) * 100)))
      : 0;

    const rcfHtml = hasRcf ? `
      <div style="font-size:11px; color:var(--text-muted); margin-bottom:10px;">
        <strong>${F.escapeHtml(rcf.facility_name || "Committed Facility")}</strong>
      </div>
      <div class="kpi-mini-grid" style="margin-bottom:12px;">
        <div class="kpi-mini-tile" style="padding:10px;">
          <div class="kpi-mini-label">Total Committed</div>
          <div class="kpi-mini-val" style="color:#0369a1;">${F.formatMoney(rcfCommitted, "USD", 1, "M")}</div>
        </div>
        <div class="kpi-mini-tile" style="padding:10px;">
          <div class="kpi-mini-label">Undrawn Available</div>
          <div class="kpi-mini-val" style="color:#15803d;">${F.formatMoney(rcfUndrawn, "USD", 1, "M")}</div>
        </div>
      </div>
      ${rcfCommitted != null && rcfDrawn != null ? `
        <div style="margin-bottom:12px;">
          <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--text-dim); margin-bottom:4px;">
            <span>Drawn: ${F.formatMoney(rcfDrawn, "USD", 1, "M")} (${rcfDrawnPct}%)</span>
            <span style="color:#15803d; font-weight:600;">Undrawn: ${F.formatMoney(rcfUndrawn, "USD", 1, "M")} (${100 - rcfDrawnPct}%)</span>
          </div>
          <div style="background:#e2e8f0; height:9px; border-radius:5px; overflow:hidden; display:flex;">
            <div style="background:#d97706; width:${rcfDrawnPct}%; height:100%;"></div>
            <div style="background:#15803d; width:${100 - rcfDrawnPct}%; height:100%;"></div>
          </div>
        </div>
      ` : ""}
      <div class="drawer-table-wrap">
        <table class="drawer-table" style="margin:0; font-size:10.5px;">
          <tr><td style="color:var(--text-dim); width:42%;">Drawn Margin</td><td style="font-weight:600;">${F.escapeHtml(rcf.drawn_margin || "Not disclosed")}</td></tr>
          <tr><td style="color:var(--text-dim);">Commitment Fee</td><td>${F.escapeHtml(rcf.undrawn_commitment_fee || "Not disclosed")}</td></tr>
          <tr><td style="color:var(--text-dim);">Maturity</td><td>${F.escapeHtml(rcf.maturity || "Not disclosed")}</td></tr>
          <tr><td style="color:var(--text-dim);">Lenders</td><td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(rcf.syndicate_banks || "Not disclosed")}</td></tr>
          <tr><td style="color:var(--text-dim);">Financial Covenants</td><td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(rcf.rcf_financial_covenants || "Not disclosed")}</td></tr>
        </table>
      </div>
    ` : `<div style="color:var(--text-dim); font-size:12px; padding:12px 0;">Revolving credit facility details not disclosed on record.</div>`;

    const covEntries = Object.entries(cov || {}).filter(([, v]) => v && typeof v === "object");
    const covHtml = covEntries.length ? `
      <div class="drawer-table-wrap">
        <table class="drawer-table" style="margin:0; font-size:11px;">
          <thead>
            <tr>
              <th>Covenant / Protection</th>
              <th>Threshold / Terms</th>
              <th>Actual</th>
              <th>Headroom / Status</th>
            </tr>
          </thead>
          <tbody>
            ${covEntries.map(([k, cObj]) => `
              <tr>
                <td><strong>${F.escapeHtml(cObj.covenant_type || k.replace(/_/g, " "))}</strong></td>
                <td style="color:var(--accent-gold); font-weight:600; white-space:normal;">${F.escapeHtml(cObj.covenant_threshold || cObj.covenant_terms || "Not disclosed")}</td>
                <td style="font-weight:700;">${F.escapeHtml(cObj.actual_current || "n/a")}</td>
                <td style="white-space:normal;"><span class="badge ${String(cObj.status || "").toLowerCase().includes("breach") ? "badge-stress" : "badge-ig"}">${F.escapeHtml(cObj.status || cObj.headroom || "Disclosed")}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      ${cov.cross_default_threshold ? `<div style="margin-top:10px; font-size:11px; color:var(--text-muted);"><strong>Cross-Default:</strong> ${F.escapeHtml(cov.cross_default_threshold)}</div>` : ""}
    ` : `<div style="color:var(--text-dim); font-size:12px; padding:12px 0;">Covenant terms not disclosed on record.</div>`;

    // Earnings Presentation Intelligence
    const ed = item.earnings_presentation_intelligence || {};
    const edBlocks = [
      { title: "🎯 Guidance Targets", data: ed.management_guidance_targets },
      { title: isBank ? "🏛️ Capital & Reg Targets" : "🏗️ Capital Allocation & Capex", data: ed.capex_and_project_pipeline || ed.capital_and_regulatory_targets },
      { title: isBank ? "💧 Funding & Liquidity" : "🌍 Geographic & FX Exposure", data: ed.geographic_and_fx_exposure || ed.funding_and_liquidity_profile },
      { title: "💧 Liquidity & Highlights", data: ed.liquidity_waterfall || ed.quarterly_cadence_and_highlights }
    ].filter((b) => b.data && typeof b.data === "object" && Object.keys(b.data).length > 0);

    const gTracker = Array.isArray(item.management_guidance_tracker) ? item.management_guidance_tracker : [];
    const mqList = Array.isArray(item.management_questions) ? item.management_questions : [];
    const annList = Array.isArray(item.annotations) ? item.annotations : [];

    return `
      <td colspan="20">
        <div class="expand-box">
          <!-- Header Action Strip -->
          <div class="drawer-header-strip">
            <div class="drawer-title-group">
              <h3>
                <span>${F.escapeHtml(m.name || m.id)} (${F.escapeHtml(m.ticker || m.id)})</span>
                <span class="badge ${ratingBadge}">${F.escapeHtml(m.rating || "NR")}</span>
                <span class="badge badge-sector">${F.escapeHtml(m.sector || "n/a")}</span>
              </h3>
              <div class="meta-tags">
                <span style="color:var(--text-dim);">Country:</span> <strong style="color:var(--text-main);">${F.escapeHtml(m.country || "n/a")}${m.region ? ` (${F.escapeHtml(m.region)})` : ""}</strong>
                <span style="color:#475569;" aria-hidden="true">|</span>
                <span style="color:var(--text-dim);">Benchmark:</span> <strong style="color:var(--accent-gold);">${F.escapeHtml(m.benchmark_bond || "n/a")}</strong>
                <span style="color:#475569;" aria-hidden="true">|</span>
                <span style="color:var(--text-dim);">Clean Px:</span> <strong style="color:var(--text-main);">${pxTxt}</strong>
                <span style="color:#475569;" aria-hidden="true">|</span>
                <span style="color:var(--text-dim);">YTM:</span> <strong style="color:var(--accent-gold);">${ytmTxt}</strong>
                <span style="color:#475569;" aria-hidden="true">|</span>
                <span style="color:var(--text-dim);">Spread:</span> <strong style="color:var(--accent-blue);">${spdTxt === "n/a" ? "n/a" : spdTxt + " bp"}</strong>
                ${histBadge}
                ${isUkrRail ? '<span style="color:#475569;" aria-hidden="true">|</span> <span class="badge badge-stress">Eurobond Moratorium / Standstill</span>' : ""}
              </div>
            </div>

            <div class="drawer-actions">
              <a href="company.html?id=${encodeURIComponent(m.id)}" class="btn-action btn-primary" style="text-decoration:none;">
                Company Summary →
              </a>
              ${sandboxBtn}
              ${dlUrl ? `<a href="${F.escapeHtml(dlUrl)}" class="btn-action" download style="background:#ecfdf5; border-color:#a7f3d0; color:#047857;">📥 Download Excel (.xlsx)</a>` : ""}
              ${ccHref ? `<a href="${F.escapeHtml(ccHref)}" class="btn-action" target="_blank" rel="noopener" style="background:#eff6ff; border-color:#bfdbfe; color:#1d4ed8;">🔗 Cognitive Credit</a>` : ""}
              ${notionHref ? `<a href="${F.escapeHtml(notionHref)}" class="btn-action" target="_blank" rel="noopener" style="background:#f8fafc; border-color:#cbd5e1; color:#0f172a;">📑 Open Notion Dossier</a>` : ""}
              <button type="button" class="btn-action" onclick="toggleRowExpand('${F.escapeHtml(m.id)}')" style="color:var(--text-muted);">✕ Close</button>
            </div>
          </div>

          <!-- Navigation Tabs -->
          <div class="drawer-nav-tabs">
            <button type="button" class="drawer-nav-btn active" data-tab="tab-fin" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-fin')">📊 Financials &amp; FCF Bridge</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-ops" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-ops')">🏭 Operational Metrics</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-cap" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-cap')">🏛️ Capital Structure &amp; Covenants</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-rec" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-rec')">⚖️ Recovery &amp; Restructuring</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-earnings" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-earnings')">📢 Guidance &amp; Disclosures</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-intel" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-intel')">📝 Footnotes (${annList.length})</button>
            <button type="button" class="drawer-nav-btn" data-tab="tab-mgmt" onclick="switchDrawerTab('${F.escapeHtml(m.id)}', 'tab-mgmt')">🎯 Mgmt Questions (${mqList.length})</button>
          </div>

          <!-- PANE 1: FINANCIALS & FCF -->
          <div class="drawer-pane active" data-pane="tab-fin">
            <div class="excel-formula-bar" id="drawer-formula-bar-${F.escapeHtml(m.id)}" style="margin-bottom:10px;">
              <div class="fx-namebox" id="drawer-fx-coord-${F.escapeHtml(m.id)}">CELL</div>
              <div class="fx-divider"></div>
              <div class="fx-symbol">fx</div>
              <div class="fx-formula-input" id="drawer-fx-text-${F.escapeHtml(m.id)}">Click any financial cell below to inspect its provenance and formula.</div>
              <div class="fx-badge-container" id="drawer-fx-badge-${F.escapeHtml(m.id)}">
                <span class="badge flag-badge-neutral" style="font-size:10.5px;">Source Audit</span>
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              <span style="font-size:11.5px; color:var(--text-muted);">Provenance: <strong>${F.escapeHtml(m.provenance || "See row sources below")}</strong></span>
              <button type="button" class="btn-action" id="btn-obs-${F.escapeHtml(m.id)}" onclick="toggleFinancialObservations('${F.escapeHtml(m.id)}')" style="font-size:11px; padding:4px 12px; background:#fffbeb; border-color:#fde68a; color:#b45309;">
                💬 Show Analyst Observations &amp; Explanations
              </button>
            </div>

            <div id="obs-panel-${F.escapeHtml(m.id)}" style="display:none; background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px; margin-bottom:14px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <h4 style="margin:0;">📝 Period Observations &amp; Variance Notes</h4>
              </div>
              <div class="drawer-table-wrap">
                <table class="drawer-table" style="margin:0; font-size:11px;">
                  <thead>
                    <tr>
                      <th style="width:72px;">Period</th>
                      <th>Revenue / Notes</th>
                      <th>EBITDA &amp; Margin</th>
                      <th>Capex</th>
                      <th>FCF</th>
                      <th>Leverage</th>
                    </tr>
                  </thead>
                  <tbody>${obsRowsHtml}</tbody>
                </table>
              </div>
            </div>

            <div class="drawer-table-wrap">
              <table class="drawer-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Status</th>
                    <th>Ccy</th>
                    ${!isBank ? `
                      <th class="num">Revenue ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">EBITDA ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Margin</th>
                      <th class="num">CFO ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Capex ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">FCF ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Cash ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Gross Debt ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Net Debt ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Net Lev</th>
                      <th class="num">Int Cov</th>
                    ` : `
                      <th class="num">Assets ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Loans ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">Deposits ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">NII ${F.escapeHtml(ccyHeaderSuffix)}</th>
                      <th class="num">NIM %</th>
                      <th class="num">CIR %</th>
                      <th class="num">ROE %</th>
                      <th class="num">NPL %</th>
                      <th class="num">CAR %</th>
                    `}
                  </tr>
                </thead>
                <tbody>${finTableRowsHtml}</tbody>
              </table>
            </div>
            <div style="margin-top:8px; font-size:11px; color:var(--text-dim); display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
              <span>Values displayed in each filing's reporting currency (Millions). Missing lines shown as n/a.</span>
              <span>Reporting currency: <strong>${F.escapeHtml(uniqueCcys.join(", ") || defaultCcy || "Not specified")}</strong></span>
            </div>

            ${!isBank ? `
              <div style="margin-top:14px; background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                  <h4 style="margin:0;">🌊 Free Cash Flow (FCF) Waterfall Bridge ${F.escapeHtml(ccyHeaderSuffix)}</h4>
                  <span class="badge badge-ig">EBITDA - Capex - Cash Interest - ΔNWC - Tax = FCF</span>
                </div>
                <div class="drawer-table-wrap">
                  <table class="drawer-table" style="margin:0; font-size:11px;">
                    <thead>
                      <tr>
                        <th style="width:70px;">Period</th>
                        <th class="num">Calculated EBITDA</th>
                        <th class="num">Less: Capex</th>
                        <th class="num">Less: Cash Interest</th>
                        <th class="num">Less: Δ Working Capital</th>
                        <th class="num">Less: Cash Tax</th>
                        <th class="num fcf-highlight">FREE CASH FLOW (FCF)</th>
                        <th class="num">FCF / EBITDA</th>
                        <th>Source / Notes</th>
                      </tr>
                    </thead>
                    <tbody>${fcfBridgeHtml}</tbody>
                  </table>
                </div>
              </div>

              <div style="margin-top:14px; background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                  <h4 style="margin:0;">⚖️ Reported vs. Calculated EBITDA Reconciliation ${F.escapeHtml(ccyHeaderSuffix)}</h4>
                  <span class="badge badge-sector">Credit Desk Audit Bridge</span>
                </div>
                <div class="drawer-table-wrap">
                  <table class="drawer-table" style="margin:0; font-size:11px;">
                    <thead>
                      <tr>
                        <th style="width:70px;">Period</th>
                        <th class="num">Reported EBITDA</th>
                        <th class="num">Calculated EBITDA</th>
                        <th class="num">Variance ${F.escapeHtml(ccyHeaderSuffix)}</th>
                        <th class="num">Variance (%)</th>
                        <th style="text-align:center;">Status</th>
                        <th>Reconciliation Commentary / Source</th>
                      </tr>
                    </thead>
                    <tbody>${ebitdaReconHtml}</tbody>
                  </table>
                </div>
              </div>
            ` : ""}
          </div>

          <!-- PANE 2: OPERATIONAL METRICS -->
          <div class="drawer-pane" data-pane="tab-ops">
            <div class="kpi-mini-grid">
              ${Object.entries(supp).length > 0 ? Object.entries(supp).map(([k, v]) => `
                <div class="kpi-mini-tile">
                  <div class="kpi-mini-label">${F.escapeHtml(k.replace(/_/g, " "))}</div>
                  <div class="kpi-mini-val" style="font-size:14px; word-break:break-word;">${typeof v === "object" && v !== null ? F.escapeHtml(JSON.stringify(v).slice(0, 120)) : F.escapeHtml(typeof v === "number" ? v.toLocaleString() : String(v))}</div>
                </div>
              `).join("") : `
                <div class="kpi-mini-tile"><div class="kpi-mini-label">Sector</div><div class="kpi-mini-val">${F.escapeHtml(m.sector || "n/a")}</div></div>
                <div class="kpi-mini-tile"><div class="kpi-mini-label">Tier</div><div class="kpi-mini-val">${F.escapeHtml(m.tier || "n/a")}</div></div>
              `}
            </div>
          </div>

          <!-- PANE 3: CAPITAL STRUCTURE & COVENANTS -->
          <div class="drawer-pane" data-pane="tab-cap">
            <div style="background:var(--bg-card); border:1px solid var(--border-color); border-radius:6px; padding:14px; margin-bottom:14px;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                <h4 style="margin:0;">🏛️ Debt Tranches &amp; Capital Structure</h4>
                <span style="font-size:11px; color:var(--text-dim);">Latest Gross Debt (${F.escapeHtml(grossDebtPick.period || "n/a")}): <strong>${F.formatMoney(grossDebtPick.val, grossDebtPick.currency, 1, "M")}</strong></span>
              </div>
              <div class="drawer-table-wrap">
                <table class="drawer-table" style="margin:0;">
                  <thead>
                    <tr>
                      <th>Tranche / Instrument</th>
                      <th>Type</th>
                      <th>Ccy</th>
                      <th class="num">Outstanding</th>
                      <th class="num">Coupon / Margin</th>
                      <th class="num">Price</th>
                      <th class="num">YTM</th>
                      <th>Seniority</th>
                      <th>Law</th>
                    </tr>
                  </thead>
                  <tbody>${tranchesHtml}</tbody>
                </table>
              </div>
            </div>

            <div class="drawer-fluid-grid">
              <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
                <h4 style="margin:0 0 10px 0;">🔄 Revolving Credit Facility (RCF) &amp; Liquidity</h4>
                ${rcfHtml}
              </div>
              <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
                <h4 style="margin:0 0 10px 0;">⚖️ Covenants &amp; Protections</h4>
                ${covHtml}
              </div>
            </div>

            <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <h4 style="margin:0;">📜 Sourced Market History (${hist.length})</h4>
              </div>
              <div class="drawer-table-wrap">
                <table class="drawer-table" style="margin:0; font-size:11px;">
                  <thead>
                    <tr>
                      <th>Date</th><th>Period</th><th>Rating</th><th class="num">Price</th><th class="num">YTM</th><th class="num">Spread (bp)</th><th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${hist.length ? hist.slice().reverse().map((s) => `
                      <tr>
                        <td><strong>${F.escapeHtml(s.date)}</strong></td>
                        <td>${F.escapeHtml(s.period_name || s.date)}</td>
                        <td>${F.escapeHtml(s.rating || "n/a")}</td>
                        <td class="num">${s.price != null ? "$" + Number(s.price).toFixed(2) : "n/a"}</td>
                        <td class="num">${s.ytm != null ? Number(s.ytm).toFixed(2) + "%" : "n/a"}</td>
                        <td class="num">${s.spread_bp != null ? "+" + s.spread_bp : "n/a"}</td>
                        <td>${F.escapeHtml(s.source || "n/a")}</td>
                      </tr>
                    `).join("") : `<tr><td colspan="7" style="text-align:center; color:var(--text-dim);">No sourced market snapshots recorded.</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- PANE 4: RECOVERY & RESTRUCTURING -->
          <div class="drawer-pane" data-pane="tab-rec">
            <div class="scenario-card">
              <div class="scenario-header" style="flex-wrap:wrap; gap:8px;">
                <span class="scenario-title">Downside Liquidation &amp; Recovery Framework</span>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <span class="scenario-recovery rec-floor">Distressed Floor: ${recPx(rec, "distressed_floor_px")}</span>
                  <span class="scenario-recovery rec-base">Base Case: ${recPx(rec, "base_case_px")}</span>
                </div>
              </div>
              <div style="margin-top:8px; font-size:12px; color:var(--text-muted); line-height:1.6;">
                <p><strong>Jurisdiction &amp; Framework:</strong> ${F.escapeHtml(rec.restructuring_framework || "Not disclosed")}</p>
                <p><strong>Stress EV Multiple:</strong> ${F.escapeHtml(rec.implied_stress_ev_multiple != null ? String(rec.implied_stress_ev_multiple) : "Not disclosed")}</p>
                <p><strong>Credit Thesis:</strong> ${F.escapeHtml(rec.thesis || "Not disclosed")}</p>
              </div>
              ${sandboxBtn ? `<div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border-color); display:flex; gap:8px; flex-wrap:wrap;">${sandboxBtn}</div>` : ""}
            </div>
          </div>

          <!-- PANE 5: GUIDANCE & DISCLOSURES -->
          <div class="drawer-pane" data-pane="tab-earnings">
            <div style="background:var(--bg-card); border:1px solid var(--border-color); border-radius:6px; padding:12px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div>
                <span style="color:var(--accent-gold); font-size:12px; font-weight:700;">SOURCE DECK:</span>
                <span style="color:var(--text-main); font-size:12px; margin-left:6px;">${F.escapeHtml(ed.source_deck || "Not disclosed")}</span>
              </div>
              ${ed.reporting_currency ? `<span class="badge badge-sector">${F.escapeHtml(ed.reporting_currency)}</span>` : ""}
            </div>

            ${gTracker.length ? `
              <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px; margin-bottom:14px;">
                <h4 style="margin:0 0 10px 0;">📊 Management Guidance Tracker</h4>
                <div class="drawer-table-wrap">
                  <table class="drawer-table" style="margin:0;">
                    <thead>
                      <tr><th>Metric</th><th>Target</th><th>Run-Rate</th><th>Status</th><th>Variance Analysis</th></tr>
                    </thead>
                    <tbody>
                      ${gTracker.map((g) => `
                        <tr>
                          <td><strong>${F.escapeHtml(g.guidance_metric || "n/a")}</strong></td>
                          <td style="color:var(--accent-gold); font-weight:600;">${F.escapeHtml(g.management_target || "n/a")}</td>
                          <td style="color:#0369a1; font-weight:700;">${F.escapeHtml(g.current_runrate || "n/a")}</td>
                          <td><span class="badge ${String(g.tracking_status || "").includes("Watch") || String(g.tracking_status || "").includes("Lag") ? "badge-stress" : "badge-ig"}">${F.escapeHtml(g.tracking_status || "Tracked")}</span></td>
                          <td style="color:var(--text-muted); white-space:normal;">${F.escapeHtml(g.variance_analysis || "n/a")}</td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : ""}

            <div class="drawer-fluid-grid">
              ${edBlocks.map((b) => `
                <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:6px; padding:14px;">
                  <h4 style="margin:0 0 10px 0;">${b.title}</h4>
                  <div class="drawer-table-wrap">
                    <table class="drawer-table" style="margin:0;">
                      ${Object.entries(b.data).map(([k, v]) => `
                        <tr>
                          <td style="font-weight:600; color:var(--text-dim); width:40%; white-space:normal;">${F.escapeHtml(k.replace(/_/g, " ").toUpperCase())}</td>
                          <td style="color:var(--text-main); white-space:normal;">${F.escapeHtml(String(v))}</td>
                        </tr>
                      `).join("")}
                    </table>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <!-- PANE 6: FOOTNOTES -->
          <div class="drawer-pane" data-pane="tab-intel">
            ${annList.length ? `
              <div class="drawer-fluid-grid">
                ${annList.map((a) => `
                  <div class="note-card" style="margin:0;">
                    <div class="note-header">
                      <span style="color:var(--accent-gold); font-weight:700; font-size:12px;">[${F.escapeHtml(a.source || "Desk")}]</span>
                      <span class="badge badge-sector">${F.escapeHtml(a.sector || m.sector || "")}</span>
                    </div>
                    <div class="note-topic" style="color:var(--text-main);">${F.escapeHtml(a.topic || "")}</div>
                    <div class="note-body">${F.escapeHtml(a.note || "")}</div>
                  </div>
                `).join("")}
              </div>
            ` : `<div style="padding:18px; color:var(--text-dim); text-align:center;">No footnotes recorded for ${F.escapeHtml(m.name || m.id)}.</div>`}
          </div>

          <!-- PANE 7: MANAGEMENT QUESTIONS -->
          <div class="drawer-pane" data-pane="tab-mgmt">
            ${mqList.length ? `
              <div style="display:flex; flex-direction:column; gap:12px;">
                ${mqList.map((q, idx) => `
                  <div style="background:var(--bg-sub); border:1px solid var(--border-color); border-radius:8px; padding:14px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                      <div style="display:flex; align-items:center; gap:8px;">
                        <span class="badge badge-sector">Question #${idx + 1}</span>
                        <strong style="color:var(--accent-gold); font-size:12px;">${F.escapeHtml(q.focus_area || "Credit Diligence")}</strong>
                      </div>
                    </div>
                    <div style="color:#0369a1; font-size:13px; font-weight:700; margin-bottom:8px;">"${F.escapeHtml(q.question || "")}"</div>
                    <div class="drawer-fluid-grid" style="margin-bottom:0;">
                      <div style="background:var(--bg-card); border-left:3px solid var(--accent-gold); padding:8px 12px; font-size:11.5px; color:var(--text-muted);">
                        <strong style="color:var(--accent-gold);">Relevance:</strong> ${F.escapeHtml(q.relevance || "n/a")}
                      </div>
                      <div style="background:var(--bg-card); border-left:3px solid #15803d; padding:8px 12px; font-size:11.5px; color:var(--text-muted);">
                        <strong style="color:#15803d;">Conviction Trigger:</strong> ${F.escapeHtml(q.conviction_trigger || "n/a")}
                      </div>
                    </div>
                  </div>
                `).join("")}
              </div>
            ` : `<div style="padding:18px; color:var(--text-dim); text-align:center;">No management diligence questions recorded.</div>`}
          </div>
        </div>
      </td>
    `;
  }

  window.exportFilteredCSV = function () {
    let csv = "Ticker,Name,Country,Sector,Rating,Bond,Price,YTM,Spread_bp\n";
    filteredIssuers.forEach((i) => {
      const m = i.metadata || {};
      const escCsv = (s) => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
      csv += `${escCsv(m.ticker)},${escCsv(m.name)},${escCsv(m.country)},${escCsv(m.sector)},${escCsv(m.rating)},${escCsv(m.benchmark_bond)},${m.price ?? ""},${m.ytm ?? ""},${m.spread_bp ?? ""}\n`;
    });
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.setAttribute("href", url);
    a.setAttribute("download", `CEMBI_Filtered_Screen_${Date.now()}.csv`);
    a.click();
  };

  // ----------------- TRENDS LOGIC (trends.html) -----------------
  let trendChartInstance = null;
  let currentTrendMode = "mkt";

  const MKT_METRIC_CONFIG = {
    spread_bp: { label: "Secondary Benchmark Spread (bp)", unit: "bp" },
    price: { label: "Clean Benchmark Bond Price ($)", unit: "$" },
    ytm: { label: "Yield to Maturity (YTM %)", unit: "%" },
    net_leverage: { label: "Net Debt / EBITDA (x)", unit: "x" }
  };

  const FIN_METRIC_CONFIG = {
    net_leverage: { label: "Net Leverage Ratio (x)" },
    ebitda_margin_pct: { label: "EBITDA Margin (%)" },
    revenue: { label: "Revenue (Reporting Ccy M)" },
    ebitda: { label: "EBITDA (Reporting Ccy M)" },
    fcf: { label: "Free Cash Flow (Reporting Ccy M)" },
    interest_coverage: { label: "Interest Coverage (x)" },
    nim_pct: { label: "Net Interest Margin (%) - Banks" },
    roe_pct: { label: "Return on Equity (%) - Banks" },
    cir_pct: { label: "Cost-to-Income Ratio (%) - Banks" }
  };

  window.setTrendMode = function (mode) {
    currentTrendMode = mode;
    const btnMkt = document.getElementById("btn-mode-mkt");
    const btnFin = document.getElementById("btn-mode-fin");
    if (btnMkt && btnFin) {
      if (mode === "mkt") {
        btnMkt.style.background = "var(--accent-blue)";
        btnMkt.style.color = "#ffffff";
        btnMkt.style.borderColor = "var(--accent-blue)";
        btnFin.style.background = "#ffffff";
        btnFin.style.color = "#475569";
        btnFin.style.borderColor = "#cbd5e1";
      } else {
        btnFin.style.background = "var(--accent-blue)";
        btnFin.style.color = "#ffffff";
        btnFin.style.borderColor = "var(--accent-blue)";
        btnMkt.style.background = "#ffffff";
        btnMkt.style.color = "#475569";
        btnMkt.style.borderColor = "#cbd5e1";
      }
    }

    const titleElem = document.getElementById("chart-main-title");
    const subtextElem = document.getElementById("trend-subtext");
    if (mode === "mkt") {
      if (titleElem) titleElem.textContent = "Secondary Market & Spread History (Sourced Snapshots)";
      if (subtextElem) subtextElem.textContent = "Only market snapshots that name a source are charted.";
    } else {
      if (titleElem) titleElem.textContent = "Multi-Period Financial Statement Trajectory";
      if (subtextElem) subtextElem.textContent = "Reported and forecast periods available across sector issuers.";
    }

    populateMetricOptions();
    renderTrendChart();
  };

  function populateMetricOptions() {
    const metricSel = document.getElementById("trend-metric");
    if (!metricSel) return;
    metricSel.innerHTML = "";
    const cfg = currentTrendMode === "mkt" ? MKT_METRIC_CONFIG : FIN_METRIC_CONFIG;
    Object.entries(cfg).forEach(([key, item]) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = item.label;
      metricSel.appendChild(opt);
    });
    metricSel.value = currentTrendMode === "mkt" ? "spread_bp" : "net_leverage";
  }

  function initTrendChart() {
    const sectorSel = document.getElementById("trend-sector");
    const metricSel = document.getElementById("trend-metric");
    if (!sectorSel || !metricSel) return;

    const issuers = getAllIssuers();
    sectorSel.innerHTML = "";
    const sectors = [...new Set(issuers.map((i) => i.metadata && i.metadata.sector).filter(Boolean))].sort();
    sectors.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      sectorSel.appendChild(opt);
    });
    if (sectors.includes("Utilities")) sectorSel.value = "Utilities";
    populateMetricOptions();

    sectorSel.addEventListener("change", renderTrendChart);
    metricSel.addEventListener("change", renderTrendChart);
    window.setTrendMode("fin");
  }

  function renderTrendChart() {
    const sectorSel = document.getElementById("trend-sector");
    const metricSel = document.getElementById("trend-metric");
    const canvas = document.getElementById("trendCanvas");
    if (!sectorSel || !metricSel || !canvas || typeof Chart === "undefined") return;

    const sec = sectorSel.value;
    const metric = metricSel.value;
    const peers = getAllIssuers().filter((i) => i.metadata && i.metadata.sector === sec);
    const colors = ["#0071e3", "#15803d", "#b45309", "#dc2626", "#7c3aed", "#0284c7", "#ea580c", "#0f766e", "#be123c", "#6d28d9"];

    const fmtLabel = (m) => {
      const n = (m && m.name) || "";
      const t = (m && m.ticker) || "";
      if (!t || n.toUpperCase().includes(`(${t.toUpperCase()})`)) return n || t;
      return `${n} (${t})`;
    };

    let labels = [];
    let datasets = [];

    if (currentTrendMode === "mkt") {
      const dateSet = new Set();
      peers.forEach((p) => sourcedHistory(p).forEach((s) => dateSet.add(s.date)));
      labels = Array.from(dateSet).sort();

      datasets = peers.map((p, idx) => {
        const histMap = {};
        sourcedHistory(p).forEach((s) => { histMap[s.date] = s; });
        const vals = labels.map((d) => (histMap[d] && histMap[d][metric] != null ? histMap[d][metric] : null));
        if (!vals.some((v) => v != null)) return null;
        return {
          label: fmtLabel(p.metadata),
          data: vals,
          borderColor: colors[idx % colors.length],
          backgroundColor: colors[idx % colors.length] + "22",
          borderWidth: 2.5,
          tension: 0.25,
          fill: false,
          pointRadius: 4,
          pointHoverRadius: 7,
          meta_history: labels.map((d) => histMap[d] || {})
        };
      }).filter(Boolean);
    } else {
      const periodSet = new Set();
      peers.forEach((p) => (p.financials_multi_year || []).forEach((f) => f && f.period && periodSet.add(f.period)));
      labels = periodSet.size ? Array.from(periodSet).sort(comparePeriodLabels) : ["2023A", "2024A", "2025A", "9M26"];
      datasets = peers.map((p, idx) => {
        const vals = labels.map((per) => {
          const f = (p.financials_multi_year || []).find((x) => x && x.period === per);
          return f && f[metric] != null ? f[metric] : null;
        });
        if (!vals.some((v) => v != null)) return null;
        return {
          label: fmtLabel(p.metadata),
          data: vals,
          borderColor: colors[idx % colors.length],
          backgroundColor: colors[idx % colors.length] + "22",
          borderWidth: 2.5,
          tension: 0.25,
          fill: false,
          pointRadius: 4,
          pointHoverRadius: 7
        };
      }).filter(Boolean);
    }

    const wrap = canvas.parentElement;
    let emptyEl = wrap ? wrap.querySelector(".trend-empty-state") : null;
    if (trendChartInstance) {
      trendChartInstance.destroy();
      trendChartInstance = null;
    }

    if (!datasets.length || !labels.length) {
      canvas.style.display = "none";
      if (wrap) {
        if (!emptyEl) {
          emptyEl = document.createElement("div");
          emptyEl.className = "trend-empty-state";
          emptyEl.style.cssText = "display:flex; flex-direction:column; align-items:center; justify-content:center; height:100%; text-align:center; padding:24px; color:#475569; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px;";
          wrap.appendChild(emptyEl);
        }
        emptyEl.style.display = "flex";
        emptyEl.innerHTML = `<strong style="color:#0f172a; font-size:14px; margin-bottom:6px;">No sourced ${currentTrendMode === "mkt" ? "market history snapshots" : "financial data points"} for ${F.escapeHtml(sec || "this sector")}</strong><span style="font-size:12.5px; max-width:520px;">Switch to <b>Multi-Period Financials</b> or select another sector/metric with sourced multi-period coverage.</span>`;
      }
    } else {
      canvas.style.display = "block";
      if (emptyEl) emptyEl.style.display = "none";
      const ctx = canvas.getContext("2d");
      trendChartInstance = new Chart(ctx, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { labels: { color: "#475569", font: { size: 11 }, boxWidth: 10 } },
            tooltip: {
              backgroundColor: "#ffffff",
              titleColor: "#0f172a",
              bodyColor: "#334155",
              borderColor: "#cbd5e1",
              borderWidth: 1,
              padding: 10
            }
          },
          scales: {
            x: { grid: { color: "rgba(0, 0, 0, 0.06)" }, ticks: { color: "#64748b" } },
            y: { grid: { color: "rgba(0, 0, 0, 0.06)" }, ticks: { color: "#64748b" } }
          }
        }
      });
    }

    const notesDiv = document.getElementById("trend-sector-notes");
    if (notesDiv) {
      const secNotes = getAllAnnotations().filter((a) => a.sector === sec).slice(0, 6);
      notesDiv.innerHTML = secNotes.map((n) => `
        <div class="note-card">
          <div style="font-size:10px; color:var(--accent-gold); text-transform:uppercase; margin-bottom:4px;">[${F.escapeHtml(n.source)}] ${F.escapeHtml(n.topic)} &bull; ${F.escapeHtml(n.issuer_name || "")}</div>
          <div style="font-size:12px; color:var(--text-main); line-height:1.4;">${F.escapeHtml(n.note)}</div>
        </div>
      `).join("");
    }
  }

  // ----------------- NOTES SEARCH (notes.html) -----------------
  function initNotesSearch() {
    const searchInput = document.getElementById("note-search");
    const srcSelect = document.getElementById("note-source-select");
    if (searchInput) searchInput.addEventListener("input", renderNotes);
    if (srcSelect) srcSelect.addEventListener("change", renderNotes);
    renderNotes();
  }

  function renderNotes() {
    const q = (document.getElementById("note-search")?.value || "").toLowerCase();
    const src = document.getElementById("note-source-select")?.value || "";
    const container = document.getElementById("notes-container");
    if (!container) return;

    const issuerNameById = {};
    getAllIssuers().forEach((it) => {
      if (it && it.metadata && it.metadata.id && it.metadata.name) {
        issuerNameById[String(it.metadata.id).toLowerCase()] = it.metadata.name;
      }
    });
    const resolveNoteIssuer = (a) => {
      const rawName = (a.issuer_name || "").trim();
      const rawId = (a.issuer_id || "").trim().toLowerCase();
      if (rawId && issuerNameById[rawId]) return issuerNameById[rawId];
      if (rawName && issuerNameById[rawName.toLowerCase()]) return issuerNameById[rawName.toLowerCase()];
      return rawName || (rawId ? rawId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Issuer");
    };

    const matches = getAllAnnotations().filter((a) => {
      if (src && !(a.source || "").toLowerCase().includes(src.toLowerCase())) return false;
      if (q) {
        const displayName = resolveNoteIssuer(a);
        const txt = `${displayName} ${a.issuer_name || ""} ${a.issuer_id || ""} ${a.sector || ""} ${a.topic || ""} ${a.note || ""}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });

    const countEl = document.getElementById("notes-count");
    if (countEl) countEl.textContent = matches.length + " annotations found";

    container.innerHTML = matches.map((a) => {
      const displayName = resolveNoteIssuer(a);
      return `
      <div class="note-card">
        <div class="note-header">
          <div class="note-issuer">${F.escapeHtml(displayName)}</div>
          <span class="badge badge-sector">${F.escapeHtml(a.sector || "")}</span>
        </div>
        <div class="note-topic">${F.escapeHtml(a.topic || "")}</div>
        <div class="note-body">${F.escapeHtml(a.note || "")}</div>
        <div class="note-footer">
          <span>Source: <strong>${F.escapeHtml(a.source || "Desk")}</strong></span>
          <button type="button" class="btn-action" data-copy-issuer="${F.escapeHtml(displayName)}" data-copy-topic="${F.escapeHtml(a.topic || "")}" data-copy-note="${F.escapeHtml(a.note || "")}" onclick="copyNoteMarkdown(this.dataset.copyIssuer, this.dataset.copyTopic, this.dataset.copyNote)" style="padding:3px 8px; font-size:10px;">
            📋 Copy
          </button>
        </div>
      </div>
    `;
    }).join("");
  }

  window.copyNoteMarkdown = function (issuer, topic, note) {
    const md = `> **[${issuer} — ${topic}]**\n> ${note}\n`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(md).then(() => alert("Copied footnote as Markdown to clipboard!"));
    }
  };

  // ----------------- GLOBAL CREDIT & MACRO NEWS MODAL -----------------
  let currentNewsFilter = "All";
  let currentNewsSearch = "";

  window.openNewsModal = function (filter = "All") {
    currentNewsFilter = filter;
    currentNewsSearch = "";
    let modal = document.getElementById("credit-news-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "credit-news-modal";
      modal.style.cssText = "position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(15,23,42,0.55); backdrop-filter:blur(4px); z-index:9999; display:flex; justify-content:center; align-items:center; padding:16px;";
      document.body.appendChild(modal);
    }
    modal.style.display = "flex";
    renderNewsModalContent();
  };

  window.openNewsModalForIssuer = function (ticker) {
    window.openNewsModal("All");
    currentNewsSearch = String(ticker || "").toUpperCase();
    renderNewsModalContent();
  };

  window.closeNewsModal = function () {
    const modal = document.getElementById("credit-news-modal");
    if (modal) modal.style.display = "none";
  };

  window.filterNews = function (category) {
    currentNewsFilter = category;
    renderNewsModalContent();
  };

  window.searchNews = function (query) {
    currentNewsSearch = String(query || "").trim().toUpperCase();
    renderNewsModalContent();
  };

  window.openIssuerFromNews = function (ticker) {
    window.closeNewsModal();
    const targetIssuer = getAllIssuers().find((i) => i.metadata && i.metadata.ticker === ticker);
    if (targetIssuer) {
      location.href = "company.html?id=" + encodeURIComponent(targetIssuer.metadata.id);
    }
  };

  function renderNewsModalContent() {
    const modal = document.getElementById("credit-news-modal");
    if (!modal) return;
    const allNews = Array.isArray(window.CREDIT_NEWS_DATA) ? window.CREDIT_NEWS_DATA : [];
    let filtered = allNews;

    if (currentNewsFilter === "Macro") filtered = allNews.filter((n) => (n.category || "").includes("Macro") || (n.ticker || "").startsWith("MACRO"));
    else if (currentNewsFilter === "Company") filtered = allNews.filter((n) => (n.category || "").includes("Company"));
    else if (currentNewsFilter === "Capital Markets") filtered = allNews.filter((n) => (n.category || "").includes("Capital Markets"));
    else if (currentNewsFilter === "Positive") filtered = allNews.filter((n) => n.credit_impact === "Positive");
    else if (currentNewsFilter === "Watch / Negative") filtered = allNews.filter((n) => n.credit_impact === "Watch" || n.credit_impact === "Negative");

    if (currentNewsSearch) {
      filtered = filtered.filter((n) =>
        (n.headline || "").toUpperCase().includes(currentNewsSearch) ||
        (n.ticker || "").toUpperCase().includes(currentNewsSearch) ||
        (n.issuer_name || "").toUpperCase().includes(currentNewsSearch) ||
        (n.impacted_issuers && n.impacted_issuers.some((t) => String(t).toUpperCase().includes(currentNewsSearch)))
      );
    }

    modal.innerHTML = `
      <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:12px; box-shadow:0 20px 50px rgba(15,23,42,0.25); width:min(1040px, 100%); max-height:90vh; display:flex; flex-direction:column; overflow:hidden; color:#0f172a;">
        <div style="padding:16px 20px; background:#f8fafc; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <h3 style="margin:0; font-size:15px; color:var(--accent-navy); text-transform:uppercase;">📰 Credit &amp; Macro News Feed</h3>
            <span class="badge badge-sector">${filtered.length} of ${allNews.length} Sourced Catalysts</span>
          </div>
          <button type="button" onclick="closeNewsModal()" style="background:transparent; border:none; color:#475569; font-size:20px; cursor:pointer;">✕</button>
        </div>

        <div style="padding:12px 20px; background:#ffffff; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            ${["All", "Macro", "Company", "Capital Markets", "Positive", "Watch / Negative"].map((cat) => `
              <button type="button" onclick="filterNews('${cat}')" class="btn-action" style="${currentNewsFilter === cat ? "background:var(--accent-navy); color:#ffffff; border-color:var(--accent-navy);" : "background:#f8fafc; color:#475569;"} font-size:11px; padding:4px 10px;">
                ${cat}
              </button>
            `).join("")}
          </div>
          <input type="text" placeholder="Filter ticker or headline..." value="${F.escapeHtml(currentNewsSearch)}" oninput="searchNews(this.value)" class="filter-input" style="min-width:180px;">
        </div>

        <div style="padding:20px; overflow-y:auto; display:flex; flex-direction:column; gap:14px;">
          ${filtered.length === 0 ? `
            <div style="text-align:center; padding:36px; color:#475569;">
              No sourced news catalysts loaded yet. Check <a href="flags.html" style="color:var(--accent-blue); font-weight:700;">Credit Flags &amp; Recommendations →</a> for fundamental credit signals.
            </div>
          ` : filtered.map((n) => {
            const impactBadge = n.credit_impact === "Positive" ? "badge-ig" : (n.credit_impact === "Negative" ? "badge-stress" : "badge-hy");
            const impactBorder = n.credit_impact === "Positive" ? "#15803d" : (n.credit_impact === "Negative" ? "#dc2626" : "#b45309");
            const safeUrl = safeHttpUrl(n.url);
            return `
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <strong style="color:#0f172a; font-size:12px;">${F.escapeHtml(n.date)}</strong>
                    <span class="badge badge-sector">${F.escapeHtml(n.ticker)}</span>
                    <span class="badge ${impactBadge}">${F.escapeHtml(n.credit_impact)}</span>
                  </div>
                  <span style="font-size:11px; color:#475569;">Source: ${F.escapeHtml(n.source || "n/a")}</span>
                </div>
                <div style="margin-bottom:8px;">
                  ${safeUrl
                    ? `<a href="${F.escapeHtml(safeUrl)}" target="_blank" rel="noopener" style="color:#0369a1; font-size:14px; font-weight:700;">${F.escapeHtml(n.headline)} ↗</a>`
                    : `<span style="color:#0369a1; font-size:14px; font-weight:700;">${F.escapeHtml(n.headline)}</span>`}
                </div>
                <div style="background:#ffffff; border-left:3px solid ${impactBorder}; padding:10px 12px; font-size:12px; color:#334155;">
                  ${F.escapeHtml(n.concise_analysis || n.credit_commentary || "")}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }
})();
