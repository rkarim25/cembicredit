/* site-header.js — unified header for every page: sections with dropdowns, breadcrumb, back button, global search.
   Loaded with `defer` after css/site-header.css. Hides legacy per-page nav link rows. */
(function () {
  "use strict";

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function getIssuers() {
    if (typeof MASTER_ISSUERS !== "undefined" && Array.isArray(MASTER_ISSUERS)) return MASTER_ISSUERS;
    if (Array.isArray(window.MASTER_ISSUERS)) return window.MASTER_ISSUERS;
    if (window.CEMBI_DATA) {
      if (Array.isArray(window.CEMBI_DATA.issuers)) return window.CEMBI_DATA.issuers;
      if (typeof window.CEMBI_DATA === "object") return Object.values(window.CEMBI_DATA);
    }
    return [];
  }

  function formatDisplayDate(raw) {
    if (!raw) return null;
    const s = String(raw).trim();
    if (!s) return null;
    if (/^\d{2}-[A-Za-z]{3}-\d{2}$/.test(s)) return s;
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      const yr = iso[1].slice(2);
      const moIdx = parseInt(iso[2], 10) - 1;
      const day = iso[3];
      if (moIdx >= 0 && moIdx < 12) return `${day}-${MONTHS[moIdx]}-${yr}`;
    }
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, "0");
      const mm = MONTHS[d.getUTCMonth()];
      const yy = String(d.getUTCFullYear()).slice(2);
      return `${dd}-${mm}-${yy}`;
    }
    return s;
  }

  function resolveBuildMeta() {
    const issuers = getIssuers();
    const buildMeta = (typeof SITE_BUILD_META !== "undefined" && SITE_BUILD_META)
      || (window.CEMBI_DATA && window.CEMBI_DATA.meta)
      || window.SITE_BUILD_META
      || null;

    let updated = null;
    if (buildMeta && buildMeta.updated) {
      updated = formatDisplayDate(buildMeta.updated);
    }

    if (!updated && issuers.length > 0) {
      let maxIso = "";
      for (let i = 0; i < issuers.length; i++) {
        const lu = issuers[i] && issuers[i].metadata && issuers[i].metadata.last_updated;
        if (lu && String(lu) > maxIso) maxIso = String(lu);
      }
      if (maxIso) updated = formatDisplayDate(maxIso);
    }

    if (!updated && window.CEMBI_FLAGS && window.CEMBI_FLAGS.generated_at) {
      updated = formatDisplayDate(window.CEMBI_FLAGS.generated_at);
    }

    if (!updated && Array.isArray(window.SOVEREIGNS)) {
      let maxAsof = "";
      for (let i = 0; i < window.SOVEREIGNS.length; i++) {
        const asof = window.SOVEREIGNS[i] && window.SOVEREIGNS[i].asof;
        if (asof && String(asof) > maxAsof) maxAsof = String(asof);
      }
      if (maxAsof) updated = formatDisplayDate(maxAsof);
    }

    if (!updated) {
      const updMeta = document.querySelector("meta[name='site-updated']");
      if (updMeta && updMeta.content && updMeta.content.trim() && updMeta.content.trim() !== "08-Oct-26") {
        updated = updMeta.content.trim();
      }
    }

    const issuerCount = (buildMeta && buildMeta.issuer_count) || issuers.length || 0;
    const verifiedCount = (buildMeta && typeof buildMeta.verified_model_count === "number")
      ? buildMeta.verified_model_count
      : null;

    return { issuerCount, verifiedCount, updated };
  }

  function buildSections(issuerCount) {
    const screenerHint = issuerCount > 0
      ? `${issuerCount} CEEMEA & EM corporates and banks`
      : "CEEMEA & EM corporates and banks";

    return [
      { id: "corporates", label: "Corporates", pages: [
        { href: "index.html", label: "Screener & comp sheet", hint: screenerHint },
        { href: "flags.html", label: "Credit flags & recommendations", hint: "Improving vs. deteriorating fundamentals" },
        { href: "company.html", label: "Company dossiers", hint: "Financials, debt, covenants, models" },
        { href: "comps.html", label: "Peer comparison", hint: "Peer groups, metrics, charts" },
        { href: "trends.html", label: "Trends", hint: "Spread and leverage history" },
        { href: "notes.html", label: "Footnotes", hint: "Annotations and watchlists" }
      ]},
      { id: "flags", label: "Credit Flags", pages: [
        { href: "flags.html", label: "All fundamental flags", hint: "Full improving, deteriorating & watch dashboard" },
        { href: "flags.html?direction=improving", label: "Improving / Opportunities", hint: "Deleveraging, FCF inflection, rating upside" },
        { href: "flags.html?direction=deteriorating", label: "Deteriorating / Concerns", hint: "FCF burn, leverage drift, maturity wall" },
        { href: "flags.html?direction=watch", label: "Watch / Special Situations", hint: "Workouts, restructurings & catalysts" }
      ]},
      { id: "sovereigns", label: "Sovereigns", pages: [
        { href: "sovereigns.html", label: "Dashboard", hint: "Comparable macro and credit data" },
        { href: "reports.html", label: "Sovereign reports", hint: "One truth document per country", match: "sovereign-credit" },
        { href: "knowledge.html", label: "Country pages", hint: "Dated facts, sources, catalysts", match: "knowledge/sovereigns" },
        { href: "local_em.html", label: "Local EM desk", hint: "GBI-EM rates and FX" },
        { href: "models/sovereigns/Sovereign_Comp_Sheet.xlsx", label: "Sovereign comp sheet (xlsx)", hint: "Download", external: true }
      ]},
      { id: "macro", label: "Macro desks", pages: [
        { href: "local_em.html", label: "GBI-EM desk", hint: "Real rates, ToT/REER, execution", keywords: "gbi-em local em fx rates carry" },
        { href: "cdx.html", label: "CDX desk", hint: "CDX HY, Xover, CDX EM", keywords: "cdx itraxx xover hy credit indices" },
        { href: "ust.html", label: "US Treasuries", hint: "Curve regime and duration", keywords: "ust treasury treasuries rates curve yields 2y 10y 30y" }
      ]},
      { id: "restructuring", label: "Restructuring", pages: [
        { href: "restructuring.html", label: "Hub", hint: "Special situations overview" },
        { href: "braskem_calculator.html", label: "Braskem", hint: "SOTP and reorg engine" },
        { href: "zoren_calculator.html", label: "Zorlu Enerji", hint: "Creditor recovery waterfall" },
        { href: "aragvi_calculator.html", label: "Aragvi / Trans-Oil", hint: "Agro SOTP valuation" }
      ]},
      { id: "research", label: "Research", pages: [
        { href: "reports.html", label: "Reports", hint: "All pipeline reports and open items" },
        { href: "knowledge.html", label: "Knowledge base", hint: "Frameworks, themes, sources" },
        { href: "knowledge.html#knowledge/themes/calendar.md", label: "Catalyst calendar", hint: "Dated events from the runs" }
      ]}
    ];
  }

  const PAGE_META = {
    "home.html": ["home", "Home"],
    "index.html": ["corporates", "Screener & comp sheet"],
    "flags.html": ["flags", "Credit Flags & Recommendations"],
    "company.html": ["corporates", "Company dossiers"],
    "comps.html": ["corporates", "Peer comparison"],
    "trends.html": ["corporates", "Trends"],
    "notes.html": ["corporates", "Footnotes"],
    "sovereigns.html": ["sovereigns", "Dashboard"],
    "local_em.html": ["macro", "GBI-EM desk"],
    "cdx.html": ["macro", "Credit indices"],
    "credit.html": ["macro", "CDX desk"],
    "ust.html": ["macro", "US Treasuries"],
    "restructuring.html": ["restructuring", "Hub"],
    "braskem_calculator.html": ["restructuring", "Braskem"],
    "braskem_background.html": ["restructuring", "Braskem background"],
    "zoren_calculator.html": ["restructuring", "Zorlu Enerji"],
    "zoren_background.html": ["restructuring", "Zorlu background"],
    "zoren_qa.html": ["restructuring", "Zorlu Q&A"],
    "aragvi_calculator.html": ["restructuring", "Aragvi / Trans-Oil"],
    "aragvi_background.html": ["restructuring", "Aragvi background"],
    "reports.html": ["research", "Reports"],
    "knowledge.html": ["research", "Knowledge base"]
  };

  const page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const meta = PAGE_META[page] || ["research", document.title.split("|")[0].trim()];
  let sectionId = meta[0];
  if (page === "reports.html" && location.hash.includes("sovereign-credit")) sectionId = "sovereigns";
  if (page === "knowledge.html" && location.hash.includes("knowledge/sovereigns")) sectionId = "sovereigns";

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function safeDecode(str) {
    try {
      return decodeURIComponent(str);
    } catch (_) {
      return str;
    }
  }

  function crumbDetail() {
    const h = safeDecode(location.hash.slice(1));
    const q = new URLSearchParams(location.search);
    if (page === "company.html" && q.get("id")) {
      const cid = q.get("id");
      const found = getIssuers().find(i => i && i.metadata && i.metadata.id === cid);
      if (found && found.metadata && found.metadata.name) return found.metadata.name;
      return cid.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    }
    if (page === "index.html" && q.get("open")) {
      const openId = q.get("open");
      const found = getIssuers().find(i => i && i.metadata && i.metadata.id === openId);
      return found ? `${found.metadata.ticker || openId.toUpperCase()} (${found.metadata.name})` : openId.toUpperCase();
    }
    if (page === "flags.html") {
      const dir = q.get("direction");
      const flag = q.get("flag");
      const parts = [];
      if (dir && dir !== "all") parts.push(dir.charAt(0).toUpperCase() + dir.slice(1));
      if (flag) parts.push(flag.replace(/_/g, " "));
      return parts.join(" · ");
    }
    if (page === "reports.html" && h) return h.replace(/-/g, " ");
    if (page === "knowledge.html" && h) return h.split("/").pop().replace(/\.md$/, "").replace(/-/g, " ");
    if (page === "sovereigns.html" && h) return h.replace(/-/g, " ");
    return "";
  }

  function searchIndex(sections) {
    const items = [
      { label: "Home — Desk overview & flags spotlight", group: "Home", href: "home.html", keywords: "home overview dashboard" }
    ];
    sections.forEach(s => s.pages.forEach(p => items.push({ label: p.label, group: s.label, href: p.href, keywords: [p.hint || "", p.keywords || ""].join(" ").trim() })));
    getIssuers().forEach(i => {
      const m = i && i.metadata ? i.metadata : {};
      if (m.name && m.id) {
        const tkr = m.ticker || m.id;
        const alreadyHasTicker = m.name.toUpperCase().includes(`(${String(tkr).toUpperCase()})`);
        items.push({ label: alreadyHasTicker ? m.name : `${m.name} (${tkr})`, group: "Issuer", href: `company.html?id=${encodeURIComponent(m.id)}`, keywords: `${m.id} ${m.country || ""} ${m.sector || ""}` });
      }
    });
    (window.SOVEREIGNS || []).forEach(s => {
      items.push({ label: `${s.country} sovereign`, group: "Sovereign", href: `sovereigns.html#${s.slug}`, keywords: s.region || "" });
    });
    return items;
  }

  function build() {
    if (document.getElementById("site-header")) return;

    const buildInfo = resolveBuildMeta();
    const sections = buildSections(buildInfo.issuerCount);

    const bar = el("div", "sh-bar");
    const brand = el("a", "sh-brand", "CEMBI Credit");
    brand.href = "home.html";
    bar.appendChild(brand);

    const nav = el("nav", "sh-sections");
    nav.setAttribute("aria-label", "Site sections");

    const homeLink = el("a", "sh-section-link" + (page === "home.html" ? " active" : ""), "Home");
    homeLink.href = "home.html";
    nav.appendChild(homeLink);

    function positionMenu(wrap) {
      const btn = wrap.querySelector(".sh-section-btn");
      const menu = wrap.querySelector(".sh-menu");
      if (!btn || !menu) return;

      menu.style.left = "";
      menu.style.right = "";
      menu.style.maxWidth = "";

      const vw = window.innerWidth;
      if (vw <= 600) return;

      const wasHidden = getComputedStyle(menu).display === "none";
      if (wasHidden) {
        menu.style.visibility = "hidden";
        menu.style.display = "block";
      }

      const wrapRect = wrap.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const menuRect0 = menu.getBoundingClientRect();
      const menuWidth = menuRect0.width > 0 ? menuRect0.width : (menu.offsetWidth || 280);

      menu.style.left = "0px";
      menu.style.right = "auto";

      if (btnRect.left + menuWidth > vw - 12) {
        if (btnRect.right - menuWidth >= 12) {
          menu.style.left = "auto";
          menu.style.right = "0px";
        } else {
          const maxW = Math.max(160, vw - 24);
          menu.style.maxWidth = maxW + "px";
          const effWidth = Math.min(menuWidth, maxW);
          const targetLeft = Math.max(12, Math.min(btnRect.left, vw - 12 - effWidth));
          menu.style.left = Math.round(targetLeft - wrapRect.left) + "px";
          menu.style.right = "auto";
        }
      }

      const mr = menu.getBoundingClientRect();
      if (mr.width > 0) {
        if (mr.right > vw - 12) {
          const currentLeft = parseFloat(getComputedStyle(menu).left);
          const baseLeft = Number.isFinite(currentLeft) ? currentLeft : 0;
          menu.style.left = Math.round(baseLeft - (mr.right - (vw - 12))) + "px";
          menu.style.right = "auto";
        }
        const mr2 = menu.getBoundingClientRect();
        if (mr2.left < 12) {
          menu.style.left = Math.round(12 - wrapRect.left) + "px";
          menu.style.right = "auto";
          if (mr2.width > vw - 24) {
            menu.style.maxWidth = Math.max(160, vw - 24) + "px";
          }
        }
      }

      if (wasHidden) {
        menu.style.display = "";
        menu.style.visibility = "";
      }
    }

    sections.forEach(s => {
      const wrap = el("div", "sh-section" + (s.id === sectionId ? " active" : ""));
      const btn = el("button", "sh-section-btn" + (s.id === "flags" ? " sh-section-link-flags" : ""), s.label);
      btn.type = "button";
      btn.setAttribute("aria-haspopup", "true");
      const menu = el("div", "sh-menu");
      s.pages.forEach(p => {
        const a = el("a", "sh-menu-item");
        a.href = p.href;
        if (p.external) a.setAttribute("download", "");
        a.appendChild(el("span", "sh-menu-label", p.label));
        a.appendChild(el("span", "sh-menu-hint", p.hint));
        const hrefBase = p.href.split("#")[0];
        if (hrefBase === (page + location.search) || (hrefBase === page && !p.href.includes("?") && (!p.match || location.hash.includes(p.match) || location.pathname.includes(p.match)))) {
          a.classList.add("current");
        }
        menu.appendChild(a);
      });
      wrap.addEventListener("mouseenter", () => positionMenu(wrap));
      wrap.addEventListener("focusin", () => positionMenu(wrap));
      btn.onclick = (e) => {
        e.stopPropagation();
        const open = wrap.classList.contains("open");
        document.querySelectorAll(".sh-section.open").forEach(x => x.classList.remove("open"));
        if (!open) {
          wrap.classList.add("open");
          positionMenu(wrap);
        }
      };
      wrap.appendChild(btn);
      wrap.appendChild(menu);
      nav.appendChild(wrap);
    });
    bar.appendChild(nav);

    window.addEventListener("resize", () => {
      document.querySelectorAll(".sh-section.open, .sh-section:hover").forEach(positionMenu);
    });

    const right = el("div", "sh-right");
    const search = el("div", "sh-search");
    const input = el("input");
    input.type = "search";
    input.placeholder = "Search issuer, sovereign or page…";
    input.setAttribute("aria-label", "Search");
    const results = el("div", "sh-results");
    let idx = null;
    input.addEventListener("input", () => {
      idx = idx || searchIndex(sections);
      const q = input.value.trim().toLowerCase();
      results.innerHTML = "";
      if (!q) {
        results.classList.remove("open");
        return;
      }
      idx.filter(i => (i.label + " " + (i.keywords || "")).toLowerCase().includes(q)).slice(0, 12).forEach(i => {
        const a = el("a", "sh-result");
        a.href = i.href;
        a.appendChild(el("span", "sh-result-group", i.group));
        a.appendChild(el("span", null, i.label));
        results.appendChild(a);
      });
      results.classList.toggle("open", results.children.length > 0);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const first = results.querySelector("a");
        if (first) location.href = first.href;
      }
      if (e.key === "Escape") {
        results.classList.remove("open");
        input.blur();
      }
    });
    search.appendChild(input);
    search.appendChild(results);
    right.appendChild(search);
    bar.appendChild(right);

    const crumbs = el("div", "sh-crumbs");
    const sec = sections.find(s => s.id === sectionId);
    const fallbackHref = page === "home.html" ? "index.html" : (sec ? sec.pages[0].href : "home.html");
    const back = el("button", "sh-back", "← Back");
    back.type = "button";
    back.title = history.length > 1 ? "Go back to previous view" : `Go to ${sec ? sec.label : "Home"}`;
    back.onclick = () => {
      if (history.length > 1) {
        history.back();
      } else {
        location.href = fallbackHref;
      }
    };
    crumbs.appendChild(back);

    const trail = el("div", "sh-trail");

    function updateTrail() {
      trail.innerHTML = "";
      if (page === "home.html") {
        trail.appendChild(el("span", "sh-current", "Home"));
      } else {
        const a1 = el("a", null, sec ? sec.label : "Home");
        a1.href = sec ? sec.pages[0].href : "home.html";
        trail.appendChild(a1);
        trail.appendChild(el("span", "sh-sep", "›"));
        const a2 = el("a", null, meta[1]);
        a2.href = page;
        trail.appendChild(a2);
      }
      const d = crumbDetail();
      if (d) {
        trail.appendChild(el("span", "sh-sep", "›"));
        trail.appendChild(el("span", "sh-current", d));
      }
    }

    updateTrail();
    crumbs.appendChild(trail);

    const metaGroup = el("div", "sh-meta-group");
    if (buildInfo.issuerCount > 0) {
      const pillText = buildInfo.verifiedCount != null
        ? `${buildInfo.issuerCount} issuers · ${buildInfo.verifiedCount} verified models`
        : `${buildInfo.issuerCount} issuers`;
      metaGroup.appendChild(el("span", "sh-universe-pill", pillText));
    }
    if (buildInfo.updated) {
      metaGroup.appendChild(el("span", "sh-updated", "updated " + buildInfo.updated));
    }
    if (metaGroup.children.length > 0) {
      crumbs.appendChild(metaGroup);
    }

    const host = el("div", "site-header");
    host.id = "site-header";
    host.appendChild(bar);
    host.appendChild(crumbs);
    document.body.insertBefore(host, document.body.firstChild);
    document.body.classList.add("has-site-header");

    document.addEventListener("click", () => {
      document.querySelectorAll(".sh-section.open").forEach(x => x.classList.remove("open"));
      results.classList.remove("open");
    });

    window.addEventListener("hashchange", updateTrail);
    window.addEventListener("popstate", updateTrail);

    window.CEMBIHeader = {
      refreshCrumbs: updateTrail,
      getBuildMeta: resolveBuildMeta
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
