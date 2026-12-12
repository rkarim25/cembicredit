/* Dedicated Company Executive Summary Controller - CEMBI Credit Platform (Milestone M5) */
(function () {
  'use strict';

  // ---------------- FORMATTERS & M3/M4 SHIMS (PROJECT.md § Contracts 2-6) ----------------
  const Fmt = window.CEMBIFormat || {
    currencySymbol(code) {
      if (!code) return '';
      const c = String(code).trim().toUpperCase();
      if (c === 'USD') return '$';
      if (c === 'EUR') return '\u20AC';
      if (c === 'GBP') return '\u00A3';
      return c + ' ';
    },
    formatMoney(val, currency, decimals = 1, suffix = 'M') {
      if (val === null || val === undefined || val === '' || Number.isNaN(Number(val))) return 'n/a';
      let num = Number(val);
      if (Math.abs(num) < 1e-9) num = 0;
      const absStr = (decimals != null
        ? Math.abs(num).toFixed(decimals)
        : Math.abs(num).toLocaleString(undefined, { maximumFractionDigits: 1 })) + (suffix || '');
      const sym = this.currencySymbol(currency);
      return num < 0 ? `-${sym}${absStr}` : `${sym}${absStr}`;
    },
    formatOutflow(val, currency, decimals = 1, suffix = 'M') {
      if (val === null || val === undefined || val === '' || Number.isNaN(Number(val))) return 'n/a';
      const num = Math.abs(Number(val));
      const sym = this.currencySymbol(currency);
      const absStr = (decimals != null
        ? num.toFixed(decimals)
        : num.toLocaleString(undefined, { maximumFractionDigits: 1 })) + (suffix || '');
      if (num < 1e-9) return `${sym}${absStr}`;
      return `-${sym}${absStr}`;
    },
    latestReportedRow(issuer) {
      return selectLatestPeriods(issuer);
    },
    notionUrl(notionId) {
      if (!notionId) return null;
      const hex = String(notionId).replace(/-/g, '').trim();
      return /^[0-9a-fA-F]{32}$/.test(hex) ? `https://www.notion.so/${hex}` : null;
    },
    isModelVerified(issuer, manifest) {
      const m = (issuer && issuer.metadata) || {};
      if (m.model_verified === true) return true;
      const id = m.id;
      return Boolean(manifest && manifest.issuers && id && manifest.issuers[id] && manifest.issuers[id].verified === true);
    }
  };

  function getAllIssuers() {
    if (window.CEMBI_DATA && Array.isArray(window.CEMBI_DATA.issuers)) return window.CEMBI_DATA.issuers;
    if (typeof MASTER_ISSUERS !== 'undefined' && Array.isArray(MASTER_ISSUERS)) return MASTER_ISSUERS;
    if (Array.isArray(window.MASTER_ISSUERS)) return window.MASTER_ISSUERS;
    return [];
  }

  function getAllAnnotations() {
    if (window.CEMBI_DATA && Array.isArray(window.CEMBI_DATA.annotations)) return window.CEMBI_DATA.annotations;
    if (typeof MASTER_ANNOTATIONS !== 'undefined' && Array.isArray(MASTER_ANNOTATIONS)) return MASTER_ANNOTATIONS;
    if (Array.isArray(window.MASTER_ANNOTATIONS)) return window.MASTER_ANNOTATIONS;
    return [];
  }

  function getSiteBuildMeta() {
    if (window.CEMBI_DATA && window.CEMBI_DATA.meta) return window.CEMBI_DATA.meta;
    if (typeof SITE_BUILD_META !== 'undefined') return SITE_BUILD_META;
    return window.SITE_BUILD_META || null;
  }

  // ---------------- STATE ----------------
  let currentIssuer = null;
  let currentNoteCategory = 'thesis';
  let activeEditingNoteId = null;
  let _manifestCache = null;
  let _manifestPromise = null;
  let _ccDataCache = null;
  let _ccActiveSheet = 'Annual and Quarterly';
  let _ccShowFormulas = false;
  let _dirSearchQuery = '';
  let _dirTypeFilter = 'all';

  // ---------------- SAFE ESCAPING & FORMATTING ----------------
  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHttpUrl(u) {
    if (!u || typeof u !== 'string') return null;
    const trimmed = u.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  }

  function isNum(val) {
    return val !== null && val !== undefined && val !== '' && !Number.isNaN(Number(val));
  }

  function fmtMoneySafe(val, currency, decimals = 1, suffix = 'M') {
    if (!isNum(val)) return 'n/a';
    const curr = currency ? String(currency).trim().toUpperCase() : '';
    return Fmt.formatMoney(Number(val), curr, decimals, suffix);
  }

  function fmtOutflowSafe(val, currency, decimals = 1, suffix = 'M') {
    if (!isNum(val)) return 'n/a';
    const curr = currency ? String(currency).trim().toUpperCase() : '';
    return Fmt.formatOutflow(Number(val), curr, decimals, suffix);
  }

  function fmtPct(val, decimals = 1) {
    if (!isNum(val)) return 'n/a';
    if (window.CEMBIFormat && typeof window.CEMBIFormat.formatPct === 'function') {
      return window.CEMBIFormat.formatPct(val, decimals);
    }
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    let s = n.toFixed(decimals);
    if (Number(s) === 0) s = (0).toFixed(decimals);
    return `${s}%`;
  }

  function fmtRatio(val, decimals = 2) {
    if (!isNum(val)) return 'n/a';
    if (window.CEMBIFormat && typeof window.CEMBIFormat.formatRatio === 'function') {
      return window.CEMBIFormat.formatRatio(val, decimals, 'x');
    }
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    let s = n.toFixed(decimals);
    if (Number(s) === 0) s = (0).toFixed(decimals);
    return `${s}x`;
  }

  function fmtPrice(val) {
    if (!isNum(val)) return 'n/a';
    return Number(val).toFixed(2);
  }

  function fmtSpread(val) {
    if (!isNum(val)) return 'n/a';
    const n = Math.round(Number(val));
    return `${n >= 0 ? '+' : ''}${n} bp`;
  }

  function isBankIssuer(issuer) {
    const m = (issuer && issuer.metadata) || {};
    return m.type === 'bank' || m.model_type === 'bank' || /bank/i.test(m.model_type || '') || m.sector === 'Banks';
  }

  function rowCurrency(row, issuer) {
    if (row && row.currency) return String(row.currency).trim().toUpperCase();
    const m = (issuer && issuer.metadata) || {};
    if (m.financials_currency) return String(m.financials_currency).trim().toUpperCase();
    return '';
  }

  function issuerDefaultCurrency(issuer) {
    const m = (issuer && issuer.metadata) || {};
    if (m.financials_currency) return String(m.financials_currency).trim().toUpperCase();
    const rows = (issuer && issuer.financials_multi_year) || [];
    const withCurr = rows.find(r => r && r.currency);
    return withCurr ? String(withCurr.currency).trim().toUpperCase() : (m.currency ? String(m.currency).trim().toUpperCase() : '');
  }

  // ---------------- PERIOD PARSING & SELECTION ----------------
  function parsePeriodMeta(period) {
    const p = String(period || '').trim();
    let m = p.match(/^(\d{4})A$/i);
    if (m) return { kind: 'annual', year: Number(m[1]), rank: Number(m[1]) * 100 + 90, isForecast: false };
    m = p.match(/^FY[-_ ]?(\d{2,4})$/i);
    if (m) {
      const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
      return { kind: 'annual', year: y, rank: y * 100 + 90, isForecast: false };
    }
    m = p.match(/^(\d{4})E$/i);
    if (m) return { kind: 'forecast', year: Number(m[1]), rank: Number(m[1]) * 100 + 95, isForecast: true };
    m = p.match(/^LTM[-_ ]?(?:([1-4])Q|Q([1-4]))[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const q = Number(m[1] || m[2]);
      const y = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return { kind: 'interim', year: y, rank: y * 100 + (q * 18 + 2), isForecast: false };
    }
    m = p.match(/^LTM[-_ ]?(?:([12])H|H([12]))[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const h = Number(m[1] || m[2]);
      const y = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return { kind: 'interim', year: y, rank: y * 100 + (h === 1 ? 38 : 80), isForecast: false };
    }
    m = p.match(/^LTM[-_ ]?(\d+)M[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const mo = Number(m[1]);
      const y = m[2].length === 4 ? Number(m[2]) : 2000 + Number(m[2]);
      return { kind: 'interim', year: y, rank: y * 100 + mo * 6 + 2, isForecast: false };
    }
    m = p.match(/^(?:LTM[-_ ]?(\d{2})|(\d)Q(\d{2})[-_ ]LTM|LTM[-_ ]?(\d{4}))$/i);
    if (m) {
      const y = m[4] ? Number(m[4]) : 2000 + Number(m[1] || m[3]);
      return { kind: 'interim', year: y, rank: y * 100 + 85, isForecast: false };
    }
    m = p.match(/^(\d+)M(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const mo = Number(m[1]);
      const y = m[2].length === 4 ? Number(m[2]) : 2000 + Number(m[2]);
      const moRank = mo === 9 ? 55 : (mo === 6 ? 35 : (mo === 3 ? 15 : mo * 6 + 1));
      return { kind: 'interim', year: y, rank: y * 100 + moRank, isForecast: false };
    }
    m = p.match(/^(?:H([12])|([12])H)(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const h = Number(m[1] || m[2]);
      const y = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return { kind: 'interim', year: y, rank: y * 100 + (h === 1 ? 35 : 75), isForecast: false };
    }
    m = p.match(/^(?:Q([1-4])|([1-4])Q)(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i);
    if (m) {
      const q = Number(m[1] || m[2]);
      const y = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      const qMap = { 1: 15, 2: 30, 3: 50, 4: 70 };
      return { kind: 'interim', year: y, rank: y * 100 + (qMap[q] || q * 18), isForecast: false };
    }
    return { kind: 'other', year: 0, rank: 0, isForecast: /E$/i.test(p) };
  }

  function rowHasNumericData(row) {
    if (!row || typeof row !== 'object') return false;
    const ignore = new Set(['period', 'is_audited', 'currency', 'source', 'observations', 'fiscal_year_label', 'ebitda_reconciliation_comment', 'fcf_bridge']);
    return Object.keys(row).some(k => !ignore.has(k) && isNum(row[k]));
  }

  function selectLatestPeriods(issuer) {
    const raw = Array.isArray(issuer && issuer.financials_multi_year) ? issuer.financials_multi_year : [];
    const sorted = [...raw].filter(Boolean).sort((a, b) => parsePeriodMeta(a.period).rank - parsePeriodMeta(b.period).rank);
    const nonForecast = sorted.filter(r => !parsePeriodMeta(r.period).isForecast);

    const annuals = nonForecast.filter(r => parsePeriodMeta(r.period).kind === 'annual');
    const annualNumeric = annuals.filter(rowHasNumericData);
    const audited = (annualNumeric.length ? annualNumeric[annualNumeric.length - 1] : annuals[annuals.length - 1]) || null;

    const interims = nonForecast.filter(r => parsePeriodMeta(r.period).kind === 'interim');
    const interimNumeric = interims.filter(rowHasNumericData);
    const candidateInterim = (interimNumeric.length ? interimNumeric[interimNumeric.length - 1] : interims[interims.length - 1]) || null;

    let interim = null;
    if (candidateInterim) {
      if (!audited || parsePeriodMeta(candidateInterim.period).rank > parsePeriodMeta(audited.period).rank) {
        interim = candidateInterim;
      }
    }

    const latestForecast = sorted.filter(r => parsePeriodMeta(r.period).isForecast).slice(-1)[0] || null;
    const primary = audited || interim || (nonForecast.length ? nonForecast[nonForecast.length - 1] : null);

    return { sorted, audited, interim, primary, latestForecast };
  }

  function pickPeriodMetric(primaryRow, interimRow, keys, issuer) {
    // Prefer audited/primary when present, else newer/richer interim; always tag exact period & currency
    for (const row of [primaryRow, interimRow]) {
      if (!row) continue;
      for (const k of keys) {
        if (isNum(row[k])) {
          return { val: Number(row[k]), period: row.period, currency: rowCurrency(row, issuer), row };
        }
      }
    }
    return { val: null, period: primaryRow ? primaryRow.period : (interimRow ? interimRow.period : null), currency: rowCurrency(primaryRow || interimRow, issuer), row: primaryRow || interimRow || null };
  }

  // ---------------- MANIFEST LOADING (OPTIONAL, NON-BLOCKING) ----------------
  function ensureManifestLoaded() {
    if (_manifestCache || _manifestPromise) return _manifestPromise || Promise.resolve(_manifestCache);
    _manifestPromise = fetch('database/models_manifest.json', { cache: 'no-cache' })
      .then(resp => (resp.ok ? resp.json() : null))
      .then(data => {
        _manifestCache = data;
        if (currentIssuer) updateExcelDownloadButton();
        return data;
      })
      .catch(() => null);
    return _manifestPromise;
  }

  // ---------------- URL RESOLUTION & HISTORY NAVIGATION ----------------
  function resolveIssuerFromUrl() {
    const issuers = getAllIssuers();
    const params = new URLSearchParams(window.location.search);
    const qId = (params.get('id') || params.get('ticker') || '').trim();
    if (!qId) return { status: 'missing', query: '', issuer: null };
    const lower = qId.toLowerCase();
    const byId = issuers.find(i => (i.metadata?.id || '').toLowerCase() === lower);
    if (byId) return { status: 'ok', query: qId, issuer: byId };
    const byTicker = issuers.find(i => (i.metadata?.ticker || '').toLowerCase() === lower);
    if (byTicker) return { status: 'ok', query: qId, issuer: byTicker };
    return { status: 'not_found', query: qId, issuer: null };
  }

  function syncSiteHeaderMetaAndCrumb(labelText) {
    const meta = getSiteBuildMeta();
    if (meta && meta.updated) {
      let updMeta = document.querySelector("meta[name='site-updated']");
      if (!updMeta) {
        updMeta = document.createElement('meta');
        updMeta.name = 'site-updated';
        document.head.appendChild(updMeta);
      }
      updMeta.content = meta.updated;
      const shUpd = document.querySelector('#site-header .sh-updated');
      if (shUpd) {
        shUpd.textContent = 'updated ' + meta.updated;
      } else {
        const crumbs = document.querySelector('#site-header .sh-crumbs');
        if (crumbs) {
          const span = document.createElement('span');
          span.className = 'sh-updated';
          span.textContent = 'updated ' + meta.updated;
          crumbs.appendChild(span);
        }
      }
    }

    const trail = document.querySelector('#site-header .sh-trail');
    if (trail) {
      let cur = trail.querySelector('.sh-current');
      if (labelText) {
        if (!cur) {
          const sep = document.createElement('span');
          sep.className = 'sh-sep';
          sep.textContent = '›';
          cur = document.createElement('span');
          cur.className = 'sh-current';
          trail.appendChild(sep);
          trail.appendChild(cur);
        }
        cur.textContent = labelText;
      } else if (cur) {
        const prev = cur.previousElementSibling;
        if (prev && prev.classList.contains('sh-sep')) prev.remove();
        cur.remove();
      }
    }
  }

  function navigateToCompany(issuerId, hash = '', push = true) {
    const cleanHash = hash ? '#' + String(hash).replace(/^#/, '') : '';
    const url = issuerId ? `company.html?id=${encodeURIComponent(issuerId)}${cleanHash}` : 'company.html';
    if (push) {
      history.pushState({ issuerId: issuerId || null, hash: cleanHash }, '', url);
    }
    loadAndRenderCompanyPage();
    if (cleanHash) {
      const target = document.getElementById(cleanHash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function jumpToSection(sectionId) {
    const el = document.getElementById(sectionId);
    if (!el) return;
    document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
      pill.classList.toggle('active', pill.getAttribute('data-sec') === sectionId);
    });
    const newUrl = `${window.location.pathname}${window.location.search}#${sectionId}`;
    history.pushState({ issuerId: currentIssuer?.metadata?.id || null, hash: sectionId }, '', newUrl);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------------- INITIALIZATION ----------------
  document.addEventListener('DOMContentLoaded', () => {
    wireStaticEventHandlers();
    populateIssuerSwitcher();
    loadAndRenderCompanyPage();
  });

  window.addEventListener('popstate', () => {
    const res = resolveIssuerFromUrl();
    const nextId = res.status === 'ok' ? (res.issuer?.metadata?.id || null) : null;
    const curId = currentIssuer?.metadata?.id || null;
    const h = window.location.hash.replace(/^#/, '');
    if (curId && nextId === curId) {
      document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
        pill.classList.toggle('active', h ? pill.getAttribute('data-sec') === h : pill.getAttribute('data-sec') === 'overview');
      });
      if (h) {
        const el = document.getElementById(h);
        if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }
    loadAndRenderCompanyPage();
    if (h) {
      const el = document.getElementById(h);
      if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  });

  window.addEventListener('hashchange', () => {
    const h = window.location.hash.replace(/^#/, '');
    if (h) {
      document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-sec') === h);
      });
      const el = document.getElementById(h);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  function wireStaticEventHandlers() {
    // Preserve screener URL if navigated from index.html
    try {
      if (document.referrer) {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin === window.location.origin && /index\.html$/i.test(refUrl.pathname)) {
          const backLink = document.getElementById('subnav-screener-link');
          if (backLink) backLink.href = refUrl.pathname + refUrl.search + refUrl.hash;
        }
      }
    } catch (e) {}

    const switcher = document.getElementById('issuer-switcher-select');
    if (switcher) {
      switcher.addEventListener('change', (e) => {
        const newId = e.target.value;
        if (!newId) {
          navigateToCompany('', '', true);
        } else if (!currentIssuer || newId !== currentIssuer.metadata.id) {
          navigateToCompany(newId, '', true);
        }
      });
    }

    document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.preventDefault();
        const sec = pill.getAttribute('data-sec');
        if (sec) jumpToSection(sec);
      });
    });

    const copyBtn = document.getElementById('hero-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const url = window.location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            const orig = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            setTimeout(() => { copyBtn.textContent = orig; }, 1600);
          }).catch(() => {});
        }
      });
    }

    // Personal Notes controls
    document.querySelectorAll('#note-cat-chips .note-cat-chip').forEach(btn => {
      btn.addEventListener('click', () => selectNoteCategory(btn.getAttribute('data-cat')));
    });

    const tplSelect = document.getElementById('note-template-select');
    if (tplSelect) {
      tplSelect.addEventListener('change', (e) => {
        applyNoteTemplate(e.target.value);
        e.target.value = '';
      });
    }

    const saveBtn = document.getElementById('btn-save-note');
    if (saveBtn) saveBtn.addEventListener('click', saveUserNote);

    const clearBtn = document.getElementById('btn-clear-note');
    if (clearBtn) clearBtn.addEventListener('click', clearNoteEditor);

    const exportBtn = document.getElementById('btn-export-notes-md');
    if (exportBtn) exportBtn.addEventListener('click', exportNotesMarkdown);

    const copyNotesBtn = document.getElementById('btn-copy-notes');
    if (copyNotesBtn) copyNotesBtn.addEventListener('click', copyNotesToClipboard);
  }

  function populateIssuerSwitcher() {
    const select = document.getElementById('issuer-switcher-select');
    if (!select) return;
    const issuers = getAllIssuers();
    select.innerHTML = '';

    const dirOpt = document.createElement('option');
    dirOpt.value = '';
    dirOpt.textContent = `All ${issuers.length} Issuers (Directory)`;
    select.appendChild(dirOpt);

    const sectors = {};
    issuers.forEach(i => {
      const sec = (i.metadata && i.metadata.sector) || 'Other';
      if (!sectors[sec]) sectors[sec] = [];
      sectors[sec].push(i);
    });

    Object.keys(sectors).sort().forEach(sec => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = sec;
      sectors[sec]
        .slice()
        .sort((a, b) => (a.metadata?.name || '').localeCompare(b.metadata?.name || ''))
        .forEach(i => {
          const m = i.metadata || {};
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = `${m.ticker || m.id} — ${m.name} (${m.country || ''})`;
          optgroup.appendChild(opt);
        });
      select.appendChild(optgroup);
    });
  }

  function loadAndRenderCompanyPage() {
    clearNoteEditor();
    const res = resolveIssuerFromUrl();
    const dirEl = document.getElementById('issuer-directory-view');
    const summaryEl = document.getElementById('company-summary-view');
    const jumpNav = document.getElementById('company-jump-pills');
    const switcher = document.getElementById('issuer-switcher-select');

    if (res.status !== 'ok') {
      currentIssuer = null;
      if (switcher) switcher.value = '';
      if (summaryEl) summaryEl.style.display = 'none';
      if (jumpNav) jumpNav.style.display = 'none';
      if (dirEl) dirEl.style.display = 'block';
      document.title = 'Issuer Directory | CEMBI Credit Platform';
      const headTitle = document.getElementById('page-head-title');
      if (headTitle) headTitle.textContent = 'Issuer Directory | CEMBI Credit Platform';
      syncSiteHeaderMetaAndCrumb('Directory');
      renderIssuerDirectory(res);
      return;
    }

    currentIssuer = res.issuer;
    const m = currentIssuer.metadata || {};
    _ccDataCache = null;

    if (switcher) switcher.value = m.id;
    if (dirEl) dirEl.style.display = 'none';
    if (summaryEl) summaryEl.style.display = 'block';
    if (jumpNav) jumpNav.style.display = 'flex';

    const pageTitle = `${m.name} (${m.ticker}) — Executive Credit Summary | CEMBI`;
    document.title = pageTitle;
    const headTitle = document.getElementById('page-head-title');
    if (headTitle) headTitle.textContent = pageTitle;

    syncSiteHeaderMetaAndCrumb((m.id || m.ticker || '').toUpperCase());

    if (m.model_verified === undefined) {
      ensureManifestLoaded();
    }

    renderHeroHeader();
    renderKpiStrip();
    renderFinancialsSection();
    renderCapitalStructureSection();
    renderFlagsSection();
    renderCreditViewSection();
    renderNotesAndAuditSection();

    // Sync active jump pill to URL hash if present
    const h = window.location.hash.replace(/^#/, '');
    if (h) {
      document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-sec') === h);
      });
    } else {
      document.querySelectorAll('#company-jump-pills .jump-pill').forEach(pill => {
        pill.classList.toggle('active', pill.getAttribute('data-sec') === 'overview');
      });
    }
  }

  // ---------------- 273-ISSUER DIRECTORY FALLBACK ----------------
  function renderIssuerDirectory(res) {
    const container = document.getElementById('issuer-directory-view');
    if (!container) return;
    const issuers = getAllIssuers();
    const corpCount = issuers.filter(i => !isBankIssuer(i)).length;
    const bankCount = issuers.filter(i => isBankIssuer(i)).length;

    const alertHtml = res.status === 'not_found'
      ? `<div class="directory-alert">Issuer <code>${esc(res.query)}</code> was not found in the ${issuers.length}-issuer universe. Select a company below.</div>`
      : '';

    container.innerHTML = `
      ${alertHtml}
      <div class="company-card-title">
        <div>
          <span>CEMBI Credit Issuer Directory (${issuers.length} Issuers)</span>
          <span class="sub">Select any corporate (${corpCount}) or bank (${bankCount}) for its single-page executive credit summary and Notion dossier.</span>
        </div>
      </div>
      <div class="directory-controls">
        <input type="search" id="directory-search-input" class="directory-search-input" placeholder="Search by name, ticker, country, or sector..." value="${esc(_dirSearchQuery)}" aria-label="Search issuer directory">
        <div class="directory-filter-pills" id="directory-type-pills">
          <button type="button" class="jump-pill ${_dirTypeFilter === 'all' ? 'active' : ''}" data-type="all">All (${issuers.length})</button>
          <button type="button" class="jump-pill ${_dirTypeFilter === 'corp' ? 'active' : ''}" data-type="corp">Corporates (${corpCount})</button>
          <button type="button" class="jump-pill ${_dirTypeFilter === 'bank' ? 'active' : ''}" data-type="bank">Banks (${bankCount})</button>
        </div>
      </div>
      <div id="directory-list-container"></div>
    `;

    const searchInput = document.getElementById('directory-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        _dirSearchQuery = e.target.value || '';
        renderDirectoryGrid();
      });
    }
    document.querySelectorAll('#directory-type-pills .jump-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        _dirTypeFilter = btn.getAttribute('data-type') || 'all';
        document.querySelectorAll('#directory-type-pills .jump-pill').forEach(b => b.classList.toggle('active', b === btn));
        renderDirectoryGrid();
      });
    });

    renderDirectoryGrid();
  }

  function renderDirectoryGrid() {
    const listEl = document.getElementById('directory-list-container');
    if (!listEl) return;
    const q = _dirSearchQuery.trim().toLowerCase();
    const filtered = getAllIssuers().filter(i => {
      const isB = isBankIssuer(i);
      if (_dirTypeFilter === 'bank' && !isB) return false;
      if (_dirTypeFilter === 'corp' && isB) return false;
      if (!q) return true;
      const m = i.metadata || {};
      const hay = `${m.name || ''} ${m.ticker || ''} ${m.id || ''} ${m.country || ''} ${m.sector || ''} ${m.region || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:20px; color:var(--cc-text-muted); text-align:center;">No issuers match "${esc(_dirSearchQuery)}".</div>`;
      return;
    }

    const bySector = {};
    filtered.forEach(i => {
      const sec = (i.metadata && i.metadata.sector) || 'Other';
      if (!bySector[sec]) bySector[sec] = [];
      bySector[sec].push(i);
    });

    let html = '';
    Object.keys(bySector).sort().forEach(sec => {
      const items = bySector[sec].slice().sort((a, b) => (a.metadata?.name || '').localeCompare(b.metadata?.name || ''));
      html += `
        <div class="directory-sector-group">
          <div class="directory-sector-heading">${esc(sec)} (${items.length})</div>
          <div class="directory-grid">
            ${items.map(i => {
              const m = i.metadata || {};
              const isB = isBankIssuer(i);
              const nUrl = safeHttpUrl(Fmt.notionUrl(m.notion_id));
              const pxText = isNum(m.price) ? fmtPrice(m.price) : 'n/a';
              const spdText = isNum(m.spread_bp) ? fmtSpread(m.spread_bp) : 'n/a';
              return `
                <div class="directory-issuer-card">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                    <a href="company.html?id=${encodeURIComponent(m.id)}" class="dir-issuer-link" data-id="${esc(m.id)}" style="font-weight:800; font-size:13px; color:var(--cc-blue); text-decoration:none;">
                      ${esc(m.name)}
                    </a>
                    <span class="ticker-pill" style="font-size:10.5px; padding:1px 6px;">${esc(m.ticker || m.id)}</span>
                  </div>
                  <div style="font-size:11.5px; color:var(--cc-text-muted);">
                    ${esc(m.country || '')} &bull; ${isB ? 'BANK' : 'CORP'} &bull; ${esc(m.rating || 'NR')}
                  </div>
                  <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; margin-top:2px;">
                    <span style="font-family:var(--cc-mono); color:var(--cc-text-secondary);">Px: ${pxText} | ${spdText}</span>
                    ${nUrl ? `<a href="${esc(nUrl)}" target="_blank" rel="noopener noreferrer" style="font-weight:700; color:var(--cc-text-primary);">Notion &#8599;</a>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    });

    listEl.innerHTML = html;
    listEl.querySelectorAll('.dir-issuer-link').forEach(a => {
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        const id = a.getAttribute('data-id');
        if (id) navigateToCompany(id, '', true);
      });
    });
  }

  // ---------------- SECTION 1: HERO HEADER & KPI STRIP ----------------
  function getProvenanceLabel(issuer) {
    const m = (issuer && issuer.metadata) || {};
    const fin = (issuer && issuer.financials_multi_year) || [];
    const prov = String(m.provenance || '').toLowerCase();
    if (m.cognitive_credit_model || m.cognitive_credit || prov.includes('cognitive credit')) return 'CC';
    if (fin.some(f => f && f.source)) return 'Filings';
    return 'Other Sourced';
  }

  function updateExcelDownloadButton() {
    const dlBtn = document.getElementById('hero-download-btn');
    const noteEl = document.getElementById('hero-model-unverified-note');
    if (!dlBtn || !noteEl || !currentIssuer) return;

    const m = currentIssuer.metadata || {};
    const verified = Fmt.isModelVerified(currentIssuer, _manifestCache);
    const manifestEntry = _manifestCache && _manifestCache.issuers ? _manifestCache.issuers[m.id] : null;
    const modelFile = (verified && (m.model_file || (manifestEntry && manifestEntry.model_file))) || null;

    if (verified && modelFile) {
      dlBtn.href = `models/${encodeURIComponent(modelFile)}`;
      dlBtn.setAttribute('download', modelFile);
      dlBtn.style.display = 'inline-flex';
      noteEl.style.display = 'none';
    } else {
      dlBtn.style.display = 'none';
      dlBtn.removeAttribute('href');
      dlBtn.removeAttribute('download');
      noteEl.style.display = 'inline-flex';
    }
  }

  function renderHeroHeader() {
    const m = currentIssuer.metadata || {};
    const fin = currentIssuer.financials_multi_year || [];
    const nextEarn = currentIssuer.next_earnings_release || {};
    const isBank = isBankIssuer(currentIssuer);

    document.getElementById('hero-company-name').textContent = m.name || m.id || 'Issuer';
    document.getElementById('hero-ticker').textContent = m.ticker || (m.id || '').toUpperCase();
    document.getElementById('hero-sector').textContent = m.sector || 'N/A';
    document.getElementById('hero-type').textContent = isBank ? 'BANK' : 'CORP';

    const rEl = document.getElementById('hero-rating');
    const ratingStr = m.rating || 'Not Rated';
    rEl.textContent = ratingStr;
    const tierUp = String(m.tier || '').trim().toUpperCase();
    const localScaleRe = /\.(za|il)\b|\((za|zaf|nga|pol)\)|\b(agusto|gcr|maalot|midroog|china chengxin|local)\b|\bkz[a-z]/i;
    const intlRatingStr = ratingStr.split('/').filter(seg => !localScaleRe.test(seg)).join(' / ');
    const intlNoParens = intlRatingStr.replace(/\([^)]*\)/g, ' ');
    const anyRatingTokRe = /(?:^|[\s/,(])(AAA|AA[+-]?|Aa[1-3]|A[+-]?|A[1-3]|BBB[+-]?|Baa[1-3]|BB[+-]?|Ba[1-3]|B[+-]?|B[1-3]|CCC[+-]?|CC|Caa[1-3]|Ca|C|RD|SD|D)(?=$|[\s/,)])/;
    const igTarget = anyRatingTokRe.test(intlNoParens) ? intlNoParens : intlRatingStr;
    const igTokRe = /(?:^|[\s/,(])(AAA|AA[+-]?|Aa[1-3]|A[+-]?|A[1-3]|BBB[+-]?|Baa[1-3])(?=$|[\s/,)])/;
    const multiStressRe = /(?:^|[\s/,(])(CCC[+-]?|CC|Caa[1-3]|Ca|RD|SD)(?=$|[\s/,)])/;
    const singleStressRe = /(?:^|[\s/,])(C|D)(?=$|[\s/,])/;
    const isStressTier = tierUp === 'CCC' || tierUp === 'DISTRESSED' || /^(?:CCC|CC$|C$|RD$|SD$|D$)/i.test(tierUp);
    const hasStressTok = multiStressRe.test(intlRatingStr) || singleStressRe.test(igTarget);
    const isStressRating = isStressTier || hasStressTok || (isNum(m.spread_bp) && Number(m.spread_bp) >= 700);
    const isIgTier = ['IG', 'INVESTMENT GRADE', 'AAA', 'AA', 'A', 'BBB'].includes(tierUp);
    const isIgRating = igTokRe.test(igTarget) && !hasStressTok;
    if ((isIgTier || isIgRating) && !isStressRating) {
      rEl.className = 'badge badge-ig';
    } else if (isStressRating) {
      rEl.className = 'badge badge-stress';
    } else {
      rEl.className = 'badge badge-hy';
    }

    const tierEl = document.getElementById('hero-tier');
    if (tierEl) {
      if (m.tier) {
        tierEl.textContent = `Tier: ${m.tier}`;
        tierEl.style.display = 'inline-flex';
      } else {
        tierEl.style.display = 'none';
      }
    }

    const provBadgeEl = document.getElementById('hero-provenance');
    if (provBadgeEl) {
      const pLbl = getProvenanceLabel(currentIssuer);
      provBadgeEl.textContent = pLbl;
      provBadgeEl.title = m.provenance || pLbl;
      provBadgeEl.style.display = 'inline-flex';
    }

    document.getElementById('hero-country').textContent = m.country || 'n/a';
    document.getElementById('hero-region').textContent = m.region || 'n/a';
    document.getElementById('hero-bond').textContent = m.benchmark_bond || 'n/a';

    const earnEl = document.getElementById('hero-earnings');
    if (nextEarn && nextEarn.scheduled_date) {
      const periodLbl = nextEarn.period_reporting || nextEarn.period_ending || 'Filing';
      earnEl.textContent = `${nextEarn.scheduled_date} (${periodLbl})`;
    } else {
      earnEl.textContent = 'n/a';
    }

    const updEl = document.getElementById('hero-updated');
    if (updEl) updEl.textContent = m.last_updated || 'n/a';

    // Provenance / Legacy Notice
    const provBanner = document.getElementById('hero-provenance-banner');
    if (provBanner) {
      if (!fin.some(f => f && f.source)) {
        provBanner.style.display = 'block';
        provBanner.style.background = '';
        provBanner.style.borderColor = '';
        provBanner.style.color = '';
        provBanner.innerHTML = `<strong>Unverified historical record:</strong> Financials are pending full filing reconciliation. Unreported figures are shown as <code>n/a</code>.`;
      } else if (m.provenance) {
        provBanner.style.display = 'block';
        provBanner.style.background = '#f8fafc';
        provBanner.style.borderColor = '#cbd5e1';
        provBanner.style.color = '#334155';
        provBanner.innerHTML = `<strong>Source Provenance:</strong> ${esc(m.provenance)}`;
      } else {
        provBanner.style.display = 'none';
        provBanner.style.background = '';
        provBanner.style.borderColor = '';
        provBanner.style.color = '';
      }
    }

    // Notion Dossier Link (always prominent when notion_id present)
    const notionBtn = document.getElementById('hero-notion-btn');
    if (notionBtn) {
      const nUrl = safeHttpUrl(Fmt.notionUrl(m.notion_id));
      if (nUrl) {
        notionBtn.href = nUrl;
        notionBtn.style.display = 'inline-flex';
      } else {
        notionBtn.removeAttribute('href');
        notionBtn.style.display = 'none';
      }
    }

    // Cognitive Credit Deep Link
    const ccBtn = document.getElementById('hero-cc-btn');
    if (ccBtn) {
      const ccUrl = safeHttpUrl(m.cognitive_credit_url);
      if (ccUrl) {
        ccBtn.href = ccUrl;
        ccBtn.style.display = 'inline-flex';
      } else {
        ccBtn.removeAttribute('href');
        ccBtn.style.display = 'none';
      }
    }

    // Restructuring Sandbox / Deep Dive Buttons
    const bgBtn = document.getElementById('hero-background-btn');
    const calcBtn = document.getElementById('hero-calculator-btn');
    const qaBtn = document.getElementById('hero-qa-btn');
    const hubBtn = document.getElementById('hero-restruct-hub-btn');

    const sandboxMap = {
      braskem: { bg: 'braskem_background.html', calc: 'braskem_calculator.html', label: 'Restructuring Sandbox (BRASKM)' },
      zorlu: { bg: 'zoren_background.html', calc: 'zoren_calculator.html', label: 'Restructuring Sandbox (ZOREN)', qa: 'zoren_qa.html' },
      aragvi: { bg: 'aragvi_background.html', calc: 'aragvi_calculator.html', label: 'Restructuring Sandbox (ARAGVI)' }
    };
    const sb = sandboxMap[m.id];

    if (bgBtn) {
      if (sb && sb.bg) { bgBtn.href = sb.bg; bgBtn.style.display = 'inline-flex'; }
      else bgBtn.style.display = 'none';
    }
    if (calcBtn) {
      if (sb && sb.calc) { calcBtn.href = sb.calc; calcBtn.textContent = sb.label; calcBtn.style.display = 'inline-flex'; }
      else calcBtn.style.display = 'none';
    }
    if (qaBtn) {
      if (sb && sb.qa) { qaBtn.href = sb.qa; qaBtn.style.display = 'inline-flex'; }
      else qaBtn.style.display = 'none';
    }
    if (hubBtn) {
      const ratingTokens = String(m.rating || '').split(/[\s\/(),;:]+/).filter(Boolean);
      const isDistressedRating = ratingTokens.some(tok => /^(CCC[+-]?|CC[+-]?|Caa[123]|Ca|C|RD|SD|D)$/i.test(tok));
      const isDistressed = (isNum(m.spread_bp) && Number(m.spread_bp) >= 600)
        || isDistressedRating
        || ['zorlu', 'braskem', 'aragvi', 'ukr_rail', 'dtek', 'tullow', 'asg', 'liqtel', 'metinvest', 'mhp'].includes(m.id);
      if (isDistressed) {
        hubBtn.href = `restructuring.html#${encodeURIComponent(m.ticker || m.id)}`;
        hubBtn.style.display = 'inline-flex';
      } else {
        hubBtn.style.display = 'none';
      }
    }

    updateExcelDownloadButton();
  }

  function makeKpiCard({ label, value, sub, valueClass = '' }) {
    return `
      <div class="metric-box">
        <div class="metric-box-label">${esc(label)}</div>
        <div class="metric-box-value ${valueClass}">${esc(value)}</div>
        <div class="metric-box-sub">${esc(sub)}</div>
      </div>
    `;
  }

  function renderKpiStrip() {
    const grid = document.getElementById('kpi-strip-grid');
    const summaryEl = document.getElementById('kpi-period-summary');
    if (!grid) return;

    const m = currentIssuer.metadata || {};
    const isBank = isBankIssuer(currentIssuer);
    const { audited, interim, primary, latestForecast } = selectLatestPeriods(currentIssuer);
    const defCurr = issuerDefaultCurrency(currentIssuer);

    if (summaryEl) {
      const parts = [];
      if (audited) parts.push(`Latest Audited FY: ${audited.period}`);
      if (interim) parts.push(`Latest Interim: ${interim.period}`);
      if (defCurr) parts.push(`Reporting Currency: ${defCurr}`);
      if (!parts.length) parts.push('Disclosures pending filings');
      summaryEl.textContent = parts.join(' • ');
    }

    const cards = [];

    // Card 1: Benchmark Quote
    const quoteParts = [];
    if (isNum(m.price)) quoteParts.push(`Px ${fmtPrice(m.price)}`);
    if (isNum(m.ytm)) quoteParts.push(`YTM ${fmtPct(m.ytm, 2)}`);
    if (isNum(m.spread_bp)) quoteParts.push(fmtSpread(m.spread_bp));
    const pxDisplay = isNum(m.price) ? fmtPrice(m.price) : 'n/a';
    const quoteSub = quoteParts.length > 1
      ? quoteParts.slice(1).join(' | ') + (m.last_updated ? ` (${m.last_updated})` : '')
      : (m.benchmark_bond ? `${m.benchmark_bond} • Quotes await [BBG]` : 'Quotes await [BBG]');

    cards.push(makeKpiCard({
      label: 'Benchmark Quote',
      value: pxDisplay,
      sub: quoteSub,
      valueClass: isNum(m.price) && Number(m.price) < 75 ? 'val-neg' : ''
    }));

    const hasAnyNumbers = rowHasNumericData(primary) || rowHasNumericData(interim);

    if (isBank) {
      const assetsP = pickPeriodMetric(primary, interim, ['assets'], currentIssuer);
      const loansP = pickPeriodMetric(primary, interim, ['loans'], currentIssuer);
      const depositsP = pickPeriodMetric(primary, interim, ['deposits'], currentIssuer);
      const niiP = pickPeriodMetric(primary, interim, ['nii', 'net_interest_income'], currentIssuer);
      const nimP = pickPeriodMetric(primary, interim, ['nim_pct'], currentIssuer);
      const npP = pickPeriodMetric(primary, interim, ['net_profit'], currentIssuer);
      const roeP = pickPeriodMetric(primary, interim, ['roe_pct'], currentIssuer);
      const cet1P = pickPeriodMetric(primary, interim, ['cet1_pct', 'tier1_pct'], currentIssuer);
      const carP = pickPeriodMetric(primary, interim, ['car_pct'], currentIssuer);
      const nplP = pickPeriodMetric(primary, interim, ['npl_pct'], currentIssuer);
      const ldrP = pickPeriodMetric(primary, interim, ['ldr_pct'], currentIssuer);

      let ldrVal = ldrP.val;
      let ldrPeriod = ldrP.period;
      if (ldrVal === null && isNum(loansP.val) && isNum(depositsP.val) && depositsP.val > 0 && loansP.period === depositsP.period) {
        ldrVal = (loansP.val / depositsP.val) * 100;
        ldrPeriod = loansP.period;
      }

      const emptySub = hasAnyNumbers ? 'Not disclosed in period' : 'Disclosures pending filings';

      cards.push(makeKpiCard({
        label: `Total Assets ${assetsP.period ? `(${assetsP.period})` : ''}`,
        value: fmtMoneySafe(assetsP.val, assetsP.currency),
        sub: assetsP.period ? `Reported (${assetsP.currency || 'Local'})` : emptySub
      }));
      cards.push(makeKpiCard({
        label: `Net Loans ${loansP.period ? `(${loansP.period})` : ''}`,
        value: fmtMoneySafe(loansP.val, loansP.currency),
        sub: loansP.period ? `Customer Loans (${loansP.period})` : emptySub
      }));
      cards.push(makeKpiCard({
        label: `Customer Deposits ${depositsP.period ? `(${depositsP.period})` : ''}`,
        value: fmtMoneySafe(depositsP.val, depositsP.currency),
        sub: ldrVal !== null ? `LDR: ${fmtPct(ldrVal, 1)}${ldrPeriod ? ` (${ldrPeriod})` : ''}` : emptySub
      }));
      cards.push(makeKpiCard({
        label: `Net Interest Income ${niiP.period ? `(${niiP.period})` : ''}`,
        value: fmtMoneySafe(niiP.val, niiP.currency),
        sub: nimP.val !== null ? `NIM: ${fmtPct(nimP.val, 2)}${nimP.period ? ` (${nimP.period})` : ''}` : emptySub
      }));
      cards.push(makeKpiCard({
        label: `Net Profit ${npP.period ? `(${npP.period})` : ''}`,
        value: fmtMoneySafe(npP.val, npP.currency),
        sub: roeP.val !== null ? `ROE: ${fmtPct(roeP.val, 1)}${roeP.period ? ` (${roeP.period})` : ''}` : emptySub,
        valueClass: npP.val !== null && npP.val < 0 ? 'val-neg' : 'val-pos'
      }));
      cards.push(makeKpiCard({
        label: `CET1 Ratio ${cet1P.period ? `(${cet1P.period})` : ''}`,
        value: fmtPct(cet1P.val, 1),
        sub: cet1P.period ? `Regulatory Core Tier 1 (${cet1P.period})` : emptySub,
        valueClass: cet1P.val !== null && cet1P.val < 10 ? 'val-amber' : 'val-blue'
      }));
      cards.push(makeKpiCard({
        label: `Total CAR ${carP.period ? `(${carP.period})` : ''}`,
        value: fmtPct(carP.val, 1),
        sub: carP.period ? `Basel Capital Adequacy (${carP.period})` : emptySub,
        valueClass: carP.val !== null && carP.val < 12 ? 'val-amber' : 'val-pos'
      }));
      cards.push(makeKpiCard({
        label: `NPL Ratio ${nplP.period ? `(${nplP.period})` : ''}`,
        value: fmtPct(nplP.val, 2),
        sub: nplP.period ? `Stage 3 / Impaired (${nplP.period})` : emptySub,
        valueClass: nplP.val !== null && nplP.val >= 5 ? 'val-neg' : ''
      }));
    } else {
      // Corporate KPIs
      const revP = pickPeriodMetric(primary, interim, ['revenue'], currentIssuer);
      const calcEbP = pickPeriodMetric(primary, interim, ['calculated_ebitda', 'ebitda'], currentIssuer);
      const repEbP = pickPeriodMetric(primary, interim, ['reported_ebitda'], currentIssuer);
      const marginP = pickPeriodMetric(primary, interim, ['ebitda_margin_pct'], currentIssuer);
      const capexP = pickPeriodMetric(primary, interim, ['capex'], currentIssuer);
      const fcfP = pickPeriodMetric(primary, interim, ['fcf'], currentIssuer);
      const fcfConvP = pickPeriodMetric(primary, interim, ['fcf_conversion_pct'], currentIssuer);
      const cashP = pickPeriodMetric(primary, interim, ['cash'], currentIssuer);
      const gdP = pickPeriodMetric(primary, interim, ['gross_debt'], currentIssuer);
      const ndP = pickPeriodMetric(primary, interim, ['net_debt'], currentIssuer);
      const levP = pickPeriodMetric(primary, interim, ['net_leverage', 'net_leverage_cc'], currentIssuer);
      const covP = pickPeriodMetric(primary, interim, ['interest_coverage'], currentIssuer);

      const emptySub = hasAnyNumbers ? 'Not disclosed in period' : 'Disclosures pending filings';

      let revSub = revP.period ? `Reported (${revP.currency || 'Local'})` : emptySub;
      if (interim && revP.period !== interim.period && isNum(interim.revenue)) {
        revSub = `${interim.period}: ${fmtMoneySafe(interim.revenue, rowCurrency(interim, currentIssuer))}`;
      }

      cards.push(makeKpiCard({
        label: `Revenue ${revP.period ? `(${revP.period})` : ''}`,
        value: fmtMoneySafe(revP.val, revP.currency),
        sub: revSub
      }));

      let ebSubParts = [];
      if (repEbP.val !== null && calcEbP.val !== null && Math.abs(repEbP.val - calcEbP.val) > 0.05) {
        ebSubParts.push(`Rep (${repEbP.period}): ${fmtMoneySafe(repEbP.val, repEbP.currency)}`);
      }
      if (marginP.val !== null) ebSubParts.push(`Margin: ${fmtPct(marginP.val, 1)}`);
      if (interim && calcEbP.period !== interim.period && isNum(interim.calculated_ebitda ?? interim.ebitda)) {
        ebSubParts.push(`${interim.period}: ${fmtMoneySafe(interim.calculated_ebitda ?? interim.ebitda, rowCurrency(interim, currentIssuer))}`);
      }
      cards.push(makeKpiCard({
        label: `Calculated Cash EBITDA ${calcEbP.period ? `(${calcEbP.period})` : ''}`,
        value: fmtMoneySafe(calcEbP.val, calcEbP.currency),
        sub: ebSubParts.length ? ebSubParts.join(' | ') : emptySub,
        valueClass: 'val-amber'
      }));

      if (repEbP.val !== null) {
        cards.push(makeKpiCard({
          label: `Reported EBITDA ${repEbP.period ? `(${repEbP.period})` : ''}`,
          value: fmtMoneySafe(repEbP.val, repEbP.currency),
          sub: marginP.val !== null ? `Margin: ${fmtPct(marginP.val, 1)} (${marginP.period})` : `Management Reported`
        }));
      }

      cards.push(makeKpiCard({
        label: `Capex ${capexP.period ? `(${capexP.period})` : ''}`,
        value: fmtOutflowSafe(capexP.val, capexP.currency),
        sub: capexP.period ? `Capital Expenditure (${capexP.currency || 'Local'})` : emptySub
      }));

      let fcfConvText = emptySub;
      if (fcfP.val !== null) {
        const convVal = fcfConvP.val !== null ? fcfConvP.val : (calcEbP.val && calcEbP.val > 0 && fcfP.period === calcEbP.period ? (fcfP.val / calcEbP.val) * 100 : null);
        fcfConvText = convVal !== null ? `Conversion: ${fmtPct(convVal, 1)} (${fcfP.period})` : `Cash Flow (${fcfP.period})`;
      }
      cards.push(makeKpiCard({
        label: `Free Cash Flow ${fcfP.period ? `(${fcfP.period})` : ''}`,
        value: fmtMoneySafe(fcfP.val, fcfP.currency),
        sub: fcfConvText,
        valueClass: fcfP.val !== null ? (fcfP.val < 0 ? 'val-neg' : 'val-pos') : ''
      }));

      cards.push(makeKpiCard({
        label: `Cash & Equivalents ${cashP.period ? `(${cashP.period})` : ''}`,
        value: fmtMoneySafe(cashP.val, cashP.currency),
        sub: cashP.period ? `Liquidity (${cashP.currency || 'Local'})` : emptySub
      }));

      cards.push(makeKpiCard({
        label: `Gross Debt ${gdP.period ? `(${gdP.period})` : ''}`,
        value: fmtMoneySafe(gdP.val, gdP.currency),
        sub: gdP.period ? `Total Debt (${gdP.currency || 'Local'})` : emptySub
      }));

      cards.push(makeKpiCard({
        label: `Net Debt ${ndP.period ? `(${ndP.period})` : ''}`,
        value: fmtMoneySafe(ndP.val, ndP.currency),
        sub: ndP.period ? `Gross Debt - Cash (${ndP.period})` : emptySub
      }));

      let levSub = levP.period ? `Net Debt / EBITDA (${levP.period})` : emptySub;
      if (interim && levP.period !== interim.period && isNum(interim.net_leverage ?? interim.net_leverage_cc)) {
        levSub = `${interim.period}: ${fmtRatio(interim.net_leverage ?? interim.net_leverage_cc)}`;
      } else if (latestForecast && isNum(latestForecast.net_leverage)) {
        levSub = `${latestForecast.period}: ${fmtRatio(latestForecast.net_leverage)}`;
      }
      cards.push(makeKpiCard({
        label: `Net Leverage ${levP.period ? `(${levP.period})` : ''}`,
        value: fmtRatio(levP.val, 2),
        sub: levSub,
        valueClass: levP.val !== null && levP.val >= 4.5 ? 'val-neg' : (levP.val !== null && levP.val < 0 ? 'val-pos' : '')
      }));

      cards.push(makeKpiCard({
        label: `Interest Coverage ${covP.period ? `(${covP.period})` : ''}`,
        value: fmtRatio(covP.val, 2),
        sub: covP.period ? `EBITDA / Cash Interest (${covP.period})` : emptySub
      }));
    }

    grid.innerHTML = cards.join('');
  }

  // ---------------- SECTION 2: MULTI-YEAR FINANCIALS, EBITDA RECON & COLLAPSIBLES ----------------
  function renderFinancialsSection() {
    const isBank = isBankIssuer(currentIssuer);
    const { sorted } = selectLatestPeriods(currentIssuer);
    const table = document.getElementById('financials-summary-table');
    const sourcesEl = document.getElementById('financials-sources-list');
    const currPill = document.getElementById('fin-currency-pill');
    const subtitleEl = document.getElementById('fin-table-subtitle');

    const distinctCurrs = [...new Set(sorted.map(r => rowCurrency(r, currentIssuer)).filter(Boolean))];
    if (currPill) {
      if (distinctCurrs.length > 0) {
        currPill.textContent = distinctCurrs.join(' / ') + ' (M)';
        currPill.style.display = 'inline-block';
      } else {
        currPill.style.display = 'none';
      }
    }
    if (subtitleEl) {
      subtitleEl.textContent = isBank
        ? 'Reported banking income statement, balance sheet, and Basel III capital metrics'
        : 'Reported revenue, EBITDA, strict Free Cash Flow bridge, and credit ratios';
    }

    if (!sorted.length || !sorted.some(rowHasNumericData)) {
      if (table) {
        table.innerHTML = `<tbody><tr><td style="padding:20px; text-align:center; color:var(--cc-text-muted);">Financial line items pending full filing extraction for ${esc(currentIssuer.metadata?.name || '')}.</td></tr></tbody>`;
      }
    } else {
      const corpSections = [
        {
          title: 'Income Statement & Cash EBITDA',
          rows: [
            { label: 'Revenue', type: 'money', get: r => r.revenue },
            { label: 'Reported Management EBITDA', type: 'money', get: r => r.reported_ebitda },
            { label: 'Calculated Cash EBITDA', type: 'money', bold: true, get: r => r.calculated_ebitda ?? r.ebitda },
            { label: 'EBITDA Margin (%)', type: 'pct', get: r => r.ebitda_margin_pct }
          ]
        },
        {
          title: 'Free Cash Flow (FCF) Bridge',
          rows: [
            { label: 'Operating Cash Flow (CFO)', type: 'money', get: r => r.cfo },
            { label: 'less: Capital Expenditures (Capex)', type: 'outflow', get: r => r.capex },
            { label: 'less: Cash Interest Paid', type: 'outflow', get: r => r.cash_interest },
            { label: 'less: Δ Working Capital', type: 'money', get: r => r.change_in_working_capital },
            { label: 'less: Cash Taxes Paid', type: 'outflow', get: r => r.tax_expense },
            { label: 'Free Cash Flow (FCF)', type: 'money', bold: true, summary: true, get: r => r.fcf },
            { label: 'FCF Conversion (%)', type: 'pct', get: r => r.fcf_conversion_pct }
          ]
        },
        {
          title: 'Balance Sheet & Credit Ratios',
          rows: [
            { label: 'Cash & Liquid Balances', type: 'money', get: r => r.cash },
            { label: 'Consolidated Gross Debt', type: 'money', bold: true, get: r => r.gross_debt },
            { label: 'Consolidated Net Debt', type: 'money', bold: true, get: r => r.net_debt },
            { label: 'Net Leverage (x)', type: 'ratio', bold: true, get: r => r.net_leverage ?? r.net_leverage_cc },
            { label: 'Gross Leverage (x)', type: 'ratio', get: r => r.gross_leverage_cc ?? (isNum(r.gross_debt) && isNum(r.calculated_ebitda ?? r.ebitda) && (r.calculated_ebitda ?? r.ebitda) > 0 ? r.gross_debt / (r.calculated_ebitda ?? r.ebitda) : null) },
            { label: 'Interest Coverage (x)', type: 'ratio', get: r => r.interest_coverage }
          ]
        }
      ];

      const bankSections = [
        {
          title: 'Banking Income Statement',
          rows: [
            { label: 'Net Interest Income (NII)', type: 'money', bold: true, get: r => r.nii ?? r.net_interest_income },
            { label: 'Net Fee & Commission Income', type: 'money', get: r => r.fees },
            { label: 'Total Operating Income', type: 'money', bold: true, get: r => r.total_income },
            { label: 'Operating Expenses', type: 'outflow', get: r => r.opex },
            { label: 'Pre-Provision Operating Profit (PPOP)', type: 'money', bold: true, summary: true, get: r => r.ppop },
            { label: 'Loan Impairment Provisions', type: 'outflow', get: r => r.provisions },
            { label: 'Attributable Net Profit', type: 'money', bold: true, get: r => r.net_profit }
          ]
        },
        {
          title: 'Balance Sheet & Funding',
          rows: [
            { label: 'Total Consolidated Assets', type: 'money', bold: true, get: r => r.assets },
            { label: 'Net Customer Loans', type: 'money', get: r => r.loans },
            { label: 'Total Customer Deposits', type: 'money', get: r => r.deposits },
            { label: 'Total Shareholders Equity', type: 'money', get: r => r.equity },
            { label: 'Loan-to-Deposit Ratio (LDR %)', type: 'pct', get: r => r.ldr_pct ?? (isNum(r.loans) && isNum(r.deposits) && r.deposits > 0 ? (r.loans / r.deposits) * 100 : null) }
          ]
        },
        {
          title: 'Profitability, Asset Quality & Capital',
          rows: [
            { label: 'Net Interest Margin (NIM %)', type: 'pct', get: r => r.nim_pct },
            { label: 'Cost-to-Income Ratio (CIR %)', type: 'pct', get: r => r.cir_pct },
            { label: 'Return on Equity (ROE %)', type: 'pct', get: r => r.roe_pct },
            { label: 'CET1 Ratio (%)', type: 'pct', bold: true, get: r => r.cet1_pct ?? r.tier1_pct },
            { label: 'Total CAR (%)', type: 'pct', bold: true, summary: true, get: r => r.car_pct },
            { label: 'NPL Ratio (%)', type: 'pct', get: r => r.npl_pct }
          ]
        }
      ];

      const activeSections = isBank ? bankSections : corpSections;

      let thead = `
        <thead>
          <tr>
            <th style="min-width:240px;">Reported Line Item</th>
            ${sorted.map(r => {
              const c = rowCurrency(r, currentIssuer);
              const auditedTag = r.is_audited === true ? 'Audited' : (r.is_audited === false ? 'Interim' : '');
              const metaSub = [c ? `${c} M` : 'Unstated curr.', auditedTag].filter(Boolean).join(' • ');
              return `<th class="num-col" style="min-width:110px;">
                <div>${esc(r.period)}</div>
                <div style="font-size:9.5px; font-weight:600; color:var(--cc-text-muted); text-transform:none;">${esc(metaSub)}</div>
              </th>`;
            }).join('')}
          </tr>
        </thead>
      `;

      let tbody = '<tbody>';
      activeSections.forEach(sec => {
        const populatedRows = sec.rows.filter(def => sorted.some(r => isNum(def.get(r))));
        if (!populatedRows.length) return;
        tbody += `<tr class="header-row"><td colspan="${sorted.length + 1}">${esc(sec.title)}</td></tr>`;
        populatedRows.forEach(def => {
          tbody += `<tr class="${def.summary ? 'summary-row' : ''}">`;
          tbody += `<td style="font-weight:${def.bold ? '700' : '500'};">${esc(def.label)}</td>`;
          sorted.forEach(r => {
            const val = def.get(r);
            const c = rowCurrency(r, currentIssuer);
            let txt = 'n/a';
            let cls = 'num-col';
            if (def.type === 'money') {
              txt = fmtMoneySafe(val, c);
              if (isNum(val) && Number(val) < 0 && def.summary) cls += ' num-neg';
              else if (isNum(val) && Number(val) > 0 && def.summary) cls += ' num-pos';
            } else if (def.type === 'outflow') {
              txt = fmtOutflowSafe(val, c);
            } else if (def.type === 'pct') {
              txt = fmtPct(val, 1);
            } else if (def.type === 'ratio') {
              txt = fmtRatio(val, 2);
            }
            if (txt === 'n/a') cls += ' num-muted';
            tbody += `<td class="${cls}">${esc(txt)}</td>`;
          });
          tbody += '</tr>';
        });
      });
      tbody += '</tbody>';
      table.innerHTML = thead + tbody;
    }

    // Source attribution footnote
    if (sourcesEl) {
      const srcRows = sorted.filter(r => r && (r.source || r.observations));
      if (srcRows.length) {
        sourcesEl.innerHTML = `<strong>Period Sources:</strong> ` + srcRows.map(r => {
          const obsNote = typeof r.observations === 'string'
            ? r.observations
            : (r.observations && r.observations.notes ? r.observations.notes : '');
          return `<span style="display:inline-block; margin-right:14px;"><code>${esc(r.period)}</code>: ${esc(r.source || obsNote)}</span>`;
        }).join('');
      } else {
        sourcesEl.innerHTML = '';
      }
    }

    renderEbitdaReconciliationCard(sorted, isBank);
    renderFinancialsCollapsibles(sorted);
  }

  function renderEbitdaReconciliationCard(sorted, isBank) {
    const card = document.getElementById('ebitda-recon-card');
    const tbody = document.getElementById('reconciliation-tbody');
    if (!card || !tbody) return;

    if (isBank) {
      card.style.display = 'none';
      return;
    }

    const reconRows = sorted.filter(f =>
      (isNum(f.reported_ebitda) || isNum(f.calculated_ebitda)) &&
      (isNum(f.ebitda_reconciliation_variance) || Boolean(f.ebitda_reconciliation_comment) || (isNum(f.reported_ebitda) && isNum(f.calculated_ebitda)))
    );

    if (!reconRows.length) {
      card.style.display = 'none';
      return;
    }

    card.style.display = 'block';
    tbody.innerHTML = reconRows.map(f => {
      const curr = rowCurrency(f, currentIssuer);
      const rep = isNum(f.reported_ebitda) ? Number(f.reported_ebitda) : null;
      const calc = isNum(f.calculated_ebitda) ? Number(f.calculated_ebitda) : (isNum(f.ebitda) ? Number(f.ebitda) : null);
      let variance = isNum(f.ebitda_reconciliation_variance) ? Number(f.ebitda_reconciliation_variance) : null;
      if (variance === null && rep !== null && calc !== null) {
        variance = rep - calc;
      }
      const varPct = isNum(f.ebitda_reconciliation_variance_pct)
        ? Number(f.ebitda_reconciliation_variance_pct)
        : (variance !== null && calc !== null && calc !== 0 ? (variance / calc) * 100 : null);
      const isClean = varPct === null || Math.abs(varPct) <= 5.0;
      const varDisplay = variance === null
        ? 'n/a'
        : `${variance > 0 ? '+' : ''}${fmtMoneySafe(variance, curr)}`;

      return `
        <tr>
          <td><strong>${esc(f.period)}</strong></td>
          <td>${esc(curr || 'n/a')}</td>
          <td class="num-col">${esc(fmtMoneySafe(rep, curr))}</td>
          <td class="num-col num-amber">${esc(fmtMoneySafe(calc, curr))}</td>
          <td class="num-col ${variance !== null && Math.abs(variance) > 0.1 ? (variance > 0 ? 'num-neg' : 'num-pos') : ''}">${esc(varDisplay)}</td>
          <td class="num-col">${esc(varPct !== null ? fmtPct(varPct, 1) : 'n/a')}</td>
          <td><span class="badge ${isClean ? 'badge-ig' : 'badge-stress'}">${isClean ? 'Aligned' : 'Add-Back Gap'}</span></td>
          <td style="font-size:11.5px; color:var(--cc-text-secondary);">${esc(f.ebitda_reconciliation_comment || 'Reported vs. desk cash EBITDA')}</td>
        </tr>
      `;
    }).join('');
  }

  function renderNestedValue(val) {
    if (val === null || val === undefined) return '<span class="num-muted">n/a</span>';
    if (typeof val === 'number') return esc(val.toLocaleString());
    if (typeof val !== 'object') return esc(String(val));
    if (Array.isArray(val)) {
      return val.map(x => `<div>${renderNestedValue(x)}</div>`).join('');
    }
    // Nested dictionary (e.g., zorlu.quarterly_operating_metrics_2025_2026)
    const entries = Object.entries(val);
    if (!entries.length) return '<span class="num-muted">n/a</span>';
    const allNestedObjects = entries.every(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
    if (allNestedObjects) {
      const subKeys = [...new Set(entries.flatMap(([, v]) => Object.keys(v)))];
      return `
        <div class="table-scroll-wrap" style="margin-top:6px;">
          <table class="tranche-table" style="font-size:11px;">
            <thead>
              <tr>
                <th>Period / Segment</th>
                ${subKeys.map(sk => `<th>${esc(sk.replace(/_/g, ' '))}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${entries.map(([rk, rv]) => `
                <tr>
                  <td><strong>${esc(rk)}</strong></td>
                  ${subKeys.map(sk => {
                    const sv = rv[sk];
                    if (isNum(sv)) return `<td>${esc(Number(sv).toLocaleString())}</td>`;
                    if (sv !== null && typeof sv === 'object') return `<td>${esc(JSON.stringify(sv))}</td>`;
                    return `<td>${esc(sv ?? 'n/a')}</td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    return `<div class="kv-list" style="margin-top:4px;">${entries.map(([k, v]) => `
      <div class="kv-row" style="font-size:11.5px;">
        <span class="kv-label">${esc(k.replace(/_/g, ' '))}</span>
        <span class="kv-val" style="font-family:inherit; text-align:right;">${v !== null && typeof v === 'object' ? esc(JSON.stringify(v)) : esc(String(v ?? 'n/a'))}</span>
      </div>
    `).join('')}</div>`;
  }

  function renderFinancialsCollapsibles(sorted) {
    const container = document.getElementById('financials-collapsibles');
    if (!container) return;
    const blocks = [];

    // 1. Operational Drivers (supplementary_data)
    const supp = currentIssuer.supplementary_data || {};
    const suppKeys = Object.keys(supp);
    if (suppKeys.length > 0) {
      const scalarCards = [];
      const complexCards = [];
      suppKeys.forEach(k => {
        const v = supp[k];
        if (v !== null && typeof v === 'object') {
          complexCards.push(`
            <div class="company-card" style="margin-bottom:0; padding:14px;">
              <div style="font-size:12px; font-weight:700; text-transform:uppercase; color:var(--cc-text-secondary); margin-bottom:6px;">${esc(k.replace(/_/g, ' '))}</div>
              ${renderNestedValue(v)}
            </div>
          `);
        } else {
          scalarCards.push(`
            <div class="ops-driver-card">
              <div class="ops-driver-name">${esc(k.replace(/_/g, ' '))}</div>
              <div class="ops-driver-value">${isNum(v) ? esc(Number(v).toLocaleString()) : esc(v)}</div>
            </div>
          `);
        }
      });

      blocks.push(`
        <details class="cc-collapsible">
          <summary>Operational Drivers &amp; Sector KPIs (${suppKeys.length} items)</summary>
          <div class="cc-collapsible-body">
            ${scalarCards.length ? `<div class="ops-drivers-grid">${scalarCards.join('')}</div>` : ''}
            ${complexCards.length ? `<div style="display:flex; flex-direction:column; gap:12px; margin-top:${scalarCards.length ? '12px' : '0'};">${complexCards.join('')}</div>` : ''}
          </div>
        </details>
      `);
    }

    // 2. Earnings Presentation Intelligence (85 issuers)
    const epi = currentIssuer.earnings_presentation_intelligence;
    if (epi && typeof epi === 'object' && Object.keys(epi).length > 0) {
      const sections = Object.entries(epi).filter(([k]) => k !== 'source_deck' && k !== 'reporting_currency');
      blocks.push(`
        <details class="cc-collapsible">
          <summary>Earnings Presentation Intelligence${epi.source_deck ? ` — ${esc(epi.source_deck)}` : ''}</summary>
          <div class="cc-collapsible-body">
            <div class="card-auto-grid">
              ${sections.map(([sk, sv]) => `
                <div class="covenant-item">
                  <div class="covenant-title">${esc(sk.replace(/_/g, ' '))}</div>
                  <div class="covenant-body">${renderNestedValue(sv)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </details>
      `);
    }

    // 3. Commodity Sensitivity (22 issuers, zero synthetic 0.52/0.08/0.09 ratios)
    if (currentIssuer.commodity_drivers) {
      blocks.push(`
        <details class="cc-collapsible" id="commodity-details-box">
          <summary>Commodity Price &amp; Volume Sensitivity (${esc(currentIssuer.commodity_drivers.commodity_name || 'Commodity')})</summary>
          <div class="cc-collapsible-body" id="commodity-sandbox-container"></div>
        </details>
      `);
    }

    // 4. Cognitive Credit Full 300+ Line Statements (6 CC-archived issuers)
    if (currentIssuer.cognitive_credit_model || currentIssuer.metadata?.id === 'zorlu') {
      blocks.push(`
        <details class="cc-collapsible" id="cc-archive-details">
          <summary>Cognitive Credit Full Disclosures Archive (Annual, Quarterly YTD &amp; Rolling LTM)</summary>
          <div class="cc-collapsible-body" id="cc-archive-container">
            <div style="font-size:12px; color:var(--cc-text-muted);">Expand to load audited multi-sheet Cognitive Credit statements...</div>
          </div>
        </details>
      `);
    }

    container.innerHTML = blocks.join('');

    if (currentIssuer.commodity_drivers) {
      renderCommoditySensitivity(sorted);
    }

    const ccDetails = document.getElementById('cc-archive-details');
    if (ccDetails) {
      ccDetails.addEventListener('toggle', () => {
        if (ccDetails.open) loadAndRenderCognitiveCreditArchive();
      });
    }
  }

  // ---------------- COMMODITY SENSITIVITY (NO SYNTHETIC RATIOS) ----------------
  function getCommodityState() {
    const cd = currentIssuer && currentIssuer.commodity_drivers;
    if (!cd) return null;
    const key = 'cembicredit_commodity_' + currentIssuer.metadata.id;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isNum(parsed.volume) && isNum(parsed.price)) {
          return { volume: Number(parsed.volume), price: Number(parsed.price), isCustom: true, defaults: cd };
        }
      }
    } catch (e) {}
    return { volume: Number(cd.volume_guidance), price: Number(cd.price_default), isCustom: false, defaults: cd };
  }

  function saveCommodityState(vol, px, isCustom) {
    const cd = currentIssuer && currentIssuer.commodity_drivers;
    if (!cd) return;
    const key = 'cembicredit_commodity_' + currentIssuer.metadata.id;
    if (!isCustom) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ volume: vol, price: px, isCustom: true }));
  }

  function renderCommoditySensitivity(sorted) {
    const container = document.getElementById('commodity-sandbox-container');
    const state = getCommodityState();
    if (!container || !state) return;

    const cd = state.defaults;
    const periods = sorted || selectLatestPeriods(currentIssuer).sorted;
    const baseRow = periods.filter(r => parsePeriodMeta(r.period).isForecast).slice(-1)[0]
      || selectLatestPeriods(currentIssuer).audited
      || selectLatestPeriods(currentIssuer).primary;

    const curr = rowCurrency(baseRow, currentIssuer);
    const baseRev = baseRow && isNum(baseRow.revenue) ? Number(baseRow.revenue) : null;
    const baseEb = baseRow && isNum(baseRow.calculated_ebitda ?? baseRow.ebitda) ? Number(baseRow.calculated_ebitda ?? baseRow.ebitda) : null;

    const volRatio = cd.volume_guidance ? (state.volume / Number(cd.volume_guidance)) : 1;
    let priceRatio = cd.price_default ? (state.price / Number(cd.price_default)) : 1;
    if (cd.hedged_pct && cd.hedged_pct > 0 && cd.hedge_floor_price) {
      const hw = Number(cd.hedged_pct) / 100.0;
      const baseEff = (hw * Number(cd.hedge_floor_price)) + ((1 - hw) * Number(cd.price_default));
      const userEff = (hw * Number(cd.hedge_floor_price)) + ((1 - hw) * state.price);
      if (baseEff > 0) priceRatio = userEff / baseEff;
    }

    const scale = volRatio * priceRatio;
    const adjRev = baseRev !== null ? baseRev * scale : null;
    const adjEb = baseEb !== null ? baseEb * scale : null;
    const dRev = (adjRev !== null && baseRev !== null) ? (adjRev - baseRev) : null;
    const dEb = (adjEb !== null && baseEb !== null) ? (adjEb - baseEb) : null;

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="font-size:12px; color:var(--cc-text-secondary);">
          Baseline Period: <strong>${esc(baseRow ? baseRow.period : 'n/a')}</strong> &bull;
          Proportional unhedged revenue &amp; EBITDA pass-through (excludes unmodeled working capital or tax changes).
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn-action" id="cs-btn-base">Guidance Base</button>
          <button type="button" class="btn-action" id="cs-btn-bull">Bull (+10% Vol, +15% Px)</button>
          <button type="button" class="btn-action" id="cs-btn-bear">Stress (-15% Vol, -20% Px)</button>
        </div>
      </div>
      <div class="cs-inputs-grid">
        <div class="cs-input-box">
          <div style="font-size:11px; font-weight:700; color:var(--cc-text-muted); margin-bottom:6px;">Volume (${esc(cd.volume_unit || '')})</div>
          <input type="number" id="cs-vol-input" class="cs-number-input" value="${esc(state.volume)}">
          <div style="font-size:11px; color:var(--cc-text-muted); margin-top:6px;">Guidance: ${esc(cd.volume_guidance_range || cd.volume_guidance)}</div>
        </div>
        <div class="cs-input-box">
          <div style="font-size:11px; font-weight:700; color:var(--cc-text-muted); margin-bottom:6px;">Realized Price (${esc(cd.price_unit || '')})</div>
          <input type="number" id="cs-px-input" class="cs-number-input" value="${esc(state.price)}">
          <div style="font-size:11px; color:var(--cc-text-muted); margin-top:6px;">Benchmark: ${esc(cd.price_source || 'n/a')}</div>
        </div>
        <div class="cs-input-box">
          <div style="font-size:11px; font-weight:700; color:var(--cc-text-muted); margin-bottom:6px;">Proportional Sensitivity vs. ${esc(baseRow ? baseRow.period : 'Base')}</div>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-label">Adjusted Revenue</span><span class="kv-val">${esc(fmtMoneySafe(adjRev, curr))} (${dRev !== null ? esc((dRev >= 0 ? '+' : '') + fmtMoneySafe(dRev, curr)) : 'n/a'})</span></div>
            <div class="kv-row"><span class="kv-label">Adjusted EBITDA</span><span class="kv-val">${esc(fmtMoneySafe(adjEb, curr))} (${dEb !== null ? esc((dEb >= 0 ? '+' : '') + fmtMoneySafe(dEb, curr)) : 'n/a'})</span></div>
          </div>
        </div>
      </div>
    `;

    const volInput = document.getElementById('cs-vol-input');
    const pxInput = document.getElementById('cs-px-input');
    if (volInput) {
      volInput.addEventListener('change', () => {
        const v = parseFloat(volInput.value);
        if (!Number.isNaN(v) && v > 0) {
          saveCommodityState(v, state.price, true);
          renderCommoditySensitivity(periods);
        } else {
          volInput.value = String(state.volume);
        }
      });
    }
    if (pxInput) {
      pxInput.addEventListener('change', () => {
        const p = parseFloat(pxInput.value);
        if (!Number.isNaN(p) && p > 0) {
          saveCommodityState(state.volume, p, true);
          renderCommoditySensitivity(periods);
        } else {
          pxInput.value = String(state.price);
        }
      });
    }
    document.getElementById('cs-btn-base')?.addEventListener('click', () => {
      saveCommodityState(cd.volume_guidance, cd.price_default, false);
      renderCommoditySensitivity(periods);
    });
    document.getElementById('cs-btn-bull')?.addEventListener('click', () => {
      saveCommodityState(Number((cd.volume_guidance * 1.10).toFixed(1)), Number((cd.price_default * 1.15).toFixed(1)), true);
      renderCommoditySensitivity(periods);
    });
    document.getElementById('cs-btn-bear')?.addEventListener('click', () => {
      saveCommodityState(Number((cd.volume_guidance * 0.85).toFixed(1)), Number((cd.price_default * 0.80).toFixed(1)), true);
      renderCommoditySensitivity(periods);
    });
  }

  // ---------------- COGNITIVE CREDIT FULL ARCHIVE VIEWER ----------------
  async function loadAndRenderCognitiveCreditArchive() {
    const container = document.getElementById('cc-archive-container');
    if (!container || !currentIssuer) return;
    const id = currentIssuer.metadata.id;
    try {
      if (!_ccDataCache || _ccDataCache.issuer_id !== id) {
        container.innerHTML = `<div style="font-size:12px; color:var(--cc-blue);">Loading Cognitive Credit full statements for ${esc(id)}...</div>`;
        const resp = await fetch(`database/cognitive_credit_models/${encodeURIComponent(id)}_cognitive_credit.json`);
        if (!resp.ok) throw new Error('Archive unavailable');
        const data = await resp.json();
        data.issuer_id = id;
        _ccDataCache = data;
      }
      renderCcSheet(_ccActiveSheet);
    } catch (e) {
      container.innerHTML = `<div style="font-size:12px; color:var(--cc-text-muted);">Cognitive Credit full workbook archive not available locally for this issuer.</div>`;
    }
  }

  function renderCcSheet(sheetName) {
    const container = document.getElementById('cc-archive-container');
    const data = _ccDataCache;
    if (!container || !data || !data.sheets) return;
    const availTabs = Object.keys(data.sheets);
    if (!data.sheets[sheetName] && availTabs.length) sheetName = availTabs[0];
    _ccActiveSheet = sheetName;

    const sheet = data.sheets[sheetName];
    const periods = sheet.periods || [];
    let lastCategory = '';

    const rowsHtml = (sheet.rows || []).map(r => {
      let out = '';
      if (r.category && r.category !== lastCategory) {
        lastCategory = r.category;
        out += `<tr class="header-row"><td colspan="${periods.length + 1}">${esc(lastCategory)}</td></tr>`;
      }
      const hasFormula = Object.keys(r.formulas || {}).length > 0;
      out += `<tr><td style="font-weight:${hasFormula ? '700' : '400'}; min-width:260px;">${esc(r.label)}</td>`;
      periods.forEach(p => {
        const val = r.values ? r.values[p] : undefined;
        const formula = r.formulas ? r.formulas[p] : undefined;
        let disp = (val !== undefined && val !== null)
          ? (typeof val === 'number' ? val.toLocaleString(undefined, { maximumFractionDigits: 1 }) : esc(val))
          : 'n/a';
        if (_ccShowFormulas && formula) {
          disp = `<span style="color:var(--cc-blue); font-size:10.5px;">${esc(formula)}</span>`;
        }
        out += `<td class="num-col" title="${formula ? esc('Formula: ' + formula) : 'Audited Disclosure'}">${disp}</td>`;
      });
      out += '</tr>';
      return out;
    }).join('');

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${availTabs.map(tab => `<button type="button" class="jump-pill ${tab === sheetName ? 'active' : ''}" data-cctab="${esc(tab)}">${esc(tab)}</button>`).join('')}
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:11.5px; color:var(--cc-green); font-weight:700;">${esc(sheet.formula_count || 0)} Formulas | ${esc(sheet.row_count || 0)} Rows</span>
          <button type="button" class="btn-action" id="btn-cc-toggle-formulas">${_ccShowFormulas ? 'Show Values' : 'fx Show Formulas'}</button>
        </div>
      </div>
      <div class="table-scroll-wrap" style="max-height:520px; overflow:auto;">
        <table class="company-sheet-table">
          <thead>
            <tr>
              <th style="min-width:260px;">${esc(sheet.currency_unit || 'Line Item')}</th>
              ${periods.map(p => `<th class="num-col" style="min-width:86px;">${esc(p)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('[data-cctab]').forEach(btn => {
      btn.addEventListener('click', () => renderCcSheet(btn.getAttribute('data-cctab')));
    });
    document.getElementById('btn-cc-toggle-formulas')?.addEventListener('click', () => {
      _ccShowFormulas = !_ccShowFormulas;
      renderCcSheet(_ccActiveSheet);
    });
  }

  // ---------------- SECTION 3: CAPITAL STRUCTURE, MATURITIES, LIQUIDITY, COVENANTS & RECOVERY ----------------
  function renderTrancheAmount(t, kind) {
    const trCurr = t.currency ? String(t.currency).trim().toUpperCase() : '';
    const usdOut = t.amount_outstanding_usd_m ?? t.outstanding_usd_m ?? t.amount_usd_m;
    if (kind === 'issued') {
      if (trCurr === 'EUR' && isNum(t.amount_issued_eur_m)) return fmtMoneySafe(t.amount_issued_eur_m, 'EUR');
      if (trCurr === 'TRY' && isNum(t.reported_amount_issued_try_m)) return fmtMoneySafe(t.reported_amount_issued_try_m, 'TRY');
      if (isNum(t.amount_issued_usd_m)) return fmtMoneySafe(t.amount_issued_usd_m, 'USD');
      if (isNum(t.amount_usd_m)) return fmtMoneySafe(t.amount_usd_m, 'USD');
      if (isNum(t.amount_issued_eur_m)) return fmtMoneySafe(t.amount_issued_eur_m, 'EUR');
      return 'n/a';
    }
    if (trCurr === 'EUR' && isNum(t.amount_outstanding_eur_m)) return fmtMoneySafe(t.amount_outstanding_eur_m, 'EUR');
    if (trCurr === 'TRY' && isNum(t.reported_amount_issued_try_m) && isNum(t.reported_amount_try_m)) {
      return fmtMoneySafe(t.reported_amount_try_m, 'TRY');
    }
    if (isNum(usdOut)) return fmtMoneySafe(usdOut, 'USD');
    if (isNum(t.amount_outstanding_eur_m)) return fmtMoneySafe(t.amount_outstanding_eur_m, 'EUR');
    if (!isNum(t.amount_issued_usd_m) && isNum(t.reported_amount_try_m)) return fmtMoneySafe(t.reported_amount_try_m, 'TRY');
    return 'n/a';
  }

  function renderCapitalStructureSection() {
    const tranches = currentIssuer.capital_structure_tranches || [];
    const tbody = document.getElementById('tranches-tbody');
    if (tbody) {
      if (!tranches.length) {
        tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:18px; color:var(--cc-text-muted);">No individual debt tranche schedule disclosed.</td></tr>`;
      } else {
        tbody.innerHTML = tranches.map(t => {
          const name = t.tranche_name || t.instrument || 'Debt Instrument';
          const matDate = t.maturity_date || t.maturity || 'n/a';
          const trCurr = t.currency || 'n/a';
          const px = t.clean_price ?? t.price;
          const ytm = t.ytm ?? t.ytw;
          const spd = t.spread_bp ?? t.stw_bp;
          const srcLabel = t.source || (currentIssuer.metadata?.cognitive_credit_id ? 'CC / Filing' : 'Filing');

          return `
            <tr>
              <td><strong>${esc(name)}</strong>${t.seniority ? `<div style="font-size:10.5px; color:var(--cc-text-muted);">${esc(t.seniority)}</div>` : ''}</td>
              <td style="font-family:var(--cc-mono); font-size:11px; color:var(--cc-text-secondary);">${esc(t.isin || 'n/a')}</td>
              <td>${esc(t.coupon != null && t.coupon !== '' ? t.coupon : 'n/a')}</td>
              <td><strong>${esc(matDate)}</strong></td>
              <td>${esc(trCurr)}</td>
              <td class="num-col">${esc(renderTrancheAmount(t, 'issued'))}</td>
              <td class="num-col"><strong>${esc(renderTrancheAmount(t, 'outstanding'))}</strong></td>
              <td class="num-col">${esc(fmtPrice(px))}</td>
              <td class="num-col num-amber">${esc(isNum(ytm) ? fmtPct(ytm, 2) : 'n/a')}</td>
              <td class="num-col num-blue">${esc(fmtSpread(spd))}</td>
              <td style="font-size:11px; color:var(--cc-text-muted);">${esc(srcLabel)}</td>
            </tr>
          `;
        }).join('');
      }
    }

    // Debt Maturity Schedule
    const mat = currentIssuer.debt_maturities || {};
    const matDiv = document.getElementById('debt-maturities-breakdown');
    const matSub = document.getElementById('maturity-sub');
    if (matSub) matSub.textContent = mat.source ? mat.source : 'Upcoming refinancing walls';
    if (matDiv) {
      const yearOrder = [
        ['2025', '2025'],
        ['2026', '2026'],
        ['2027', '2027'],
        ['2028', '2028'],
        ['2029', '2029'],
        ['2030', '2030'],
        ['2030_plus', '2030+'],
        ['2031_plus', '2031+']
      ];
      const presentYears = yearOrder.filter(([k]) => isNum(mat[k]));
      if (!presentYears.length && !isNum(mat.total_outstanding_usd_m)) {
        matDiv.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No debt maturity schedule disclosed.</div>`;
      } else {
        const tiles = presentYears.map(([k, lbl]) => `
          <div class="maturity-tile">
            <div class="maturity-tile-year">${esc(lbl)}</div>
            <div class="maturity-tile-amt">${esc(fmtMoneySafe(mat[k], 'USD'))}</div>
          </div>
        `).join('');
        const totHtml = isNum(mat.total_outstanding_usd_m)
          ? `<div style="margin-top:12px; font-size:12px; color:var(--cc-text-secondary);">Total Maturity Schedule Debt: <strong style="font-family:var(--cc-mono); color:var(--cc-text-primary);">${esc(fmtMoneySafe(mat.total_outstanding_usd_m, 'USD'))}</strong></div>`
          : '';
        matDiv.innerHTML = `<div class="maturity-grid">${tiles}</div>${totHtml}`;
      }
    }

    // RCF & Liquidity (ZERO 300/50/250 fallbacks)
    const rcf = currentIssuer.rcf_facility_liquidity || {};
    const rcfDiv = document.getElementById('rcf-liquidity-details');
    if (rcfDiv) {
      const cap = rcf.total_committed_capacity_usd_m ?? rcf.total_credit_lines_usd_m ?? rcf.facility_size_usd_m;
      const drawn = rcf.drawn_amount_usd_m ?? rcf.drawn_usd_m;
      const undrawn = rcf.undrawn_available_usd_m ?? rcf.undrawn_committed_headroom_usd_m ?? rcf.undrawn_headroom_usd_m;
      const maturity = rcf.maturity || rcf.facility_maturity;
      const covNote = rcf.rcf_financial_covenants || rcf.financial_covenants;

      if (!isNum(cap) && !isNum(drawn) && !isNum(undrawn) && !rcf.facility_name && !maturity && !covNote) {
        rcfDiv.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No RCF / committed bank facility details disclosed.</div>`;
      } else {
        rcfDiv.innerHTML = `
          <div class="kv-list">
            ${rcf.facility_name ? `<div class="kv-row"><span class="kv-label">Facility</span><span class="kv-val" style="font-family:inherit;">${esc(rcf.facility_name)}</span></div>` : ''}
            <div class="kv-row"><span class="kv-label">Committed Capacity</span><span class="kv-val">${esc(fmtMoneySafe(cap, 'USD'))}</span></div>
            <div class="kv-row"><span class="kv-label">Drawn Balance</span><span class="kv-val ${isNum(drawn) && Number(drawn) > 0 ? 'num-neg' : ''}">${esc(fmtMoneySafe(drawn, 'USD'))}</span></div>
            <div class="kv-row"><span class="kv-label">Undrawn Headroom</span><span class="kv-val ${isNum(undrawn) && Number(undrawn) > 0 ? 'num-pos' : ''}">${esc(fmtMoneySafe(undrawn, 'USD'))}</span></div>
            <div class="kv-row"><span class="kv-label">Facility Maturity</span><span class="kv-val">${esc(maturity || 'n/a')}</span></div>
            ${rcf.drawn_margin ? `<div class="kv-row"><span class="kv-label">Margin / Fee</span><span class="kv-val" style="font-family:inherit;">${esc(rcf.drawn_margin)}${rcf.undrawn_commitment_fee ? ` (${esc(rcf.undrawn_commitment_fee)} fee)` : ''}</span></div>` : ''}
          </div>
          ${covNote ? `<div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--cc-border-soft); font-size:12px; color:var(--cc-text-secondary);"><strong>Covenants:</strong> ${esc(covNote)}</div>` : ''}
        `;
      }
    }

    // Dynamic Covenants across all 4 schema shapes (ZERO fake defaults)
    const cov = currentIssuer.covenant_analysis || {};
    const covDiv = document.getElementById('covenants-breakdown');
    if (covDiv) {
      const entries = Object.entries(cov).filter(([, v]) => v !== null && v !== undefined && v !== '');
      if (!entries.length) {
        covDiv.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No indenture covenant or regulatory floor details disclosed.</div>`;
      } else {
        covDiv.innerHTML = `<div class="card-auto-grid">${entries.map(([k, v]) => `
          <div class="covenant-item">
            <div class="covenant-title">${esc(k.replace(/_/g, ' '))}</div>
            <div class="covenant-body">${formatCovenantValue(v)}</div>
          </div>
        `).join('')}</div>`;
      }
    }

    renderRecoverySection();
  }

  function formatCovenantValue(v) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      return esc(String(v));
    }
    if (typeof v === 'object' && v !== null) {
      if (v.put_price) {
        return esc(`Put at ${v.put_price}${v.rating_downgrade_required ? ' upon rating downgrade' : ''}`);
      }
      if (v.text || v.summary || v.desc || v.covenant_terms) {
        const primary = v.covenant_type ? `<strong>${esc(v.covenant_type)}:</strong> ` : '';
        return primary + esc(v.text || v.summary || v.desc || v.covenant_terms);
      }
      return `<div class="kv-list">${Object.entries(v).filter(([, sv]) => sv !== null && sv !== undefined && sv !== '').map(([sk, sv]) => `
        <div class="kv-row" style="font-size:11.5px;">
          <span class="kv-label">${esc(sk.replace(/_/g, ' '))}</span>
          <span class="kv-val" style="font-family:inherit; text-align:right;">${typeof sv === 'object' ? esc(JSON.stringify(sv)) : esc(String(sv))}</span>
        </div>
      `).join('')}</div>`;
    }
    return 'n/a';
  }

  function renderRecoverySection() {
    const card = document.getElementById('recovery-card');
    const recDiv = document.getElementById('recovery-breakdown');
    if (!card || !recDiv) return;

    const rec = currentIssuer.recovery_analysis || {};
    const m = currentIssuer.metadata || {};
    const hasContent = isNum(rec.distressed_floor_px) || isNum(rec.base_case_px) || Boolean(rec.thesis)
      || (Array.isArray(rec.scenarios) && rec.scenarios.length > 0)
      || (Array.isArray(rec.waterfall_steps) && rec.waterfall_steps.length > 0);

    if (!hasContent) {
      card.style.display = 'none';
      return;
    }
    card.style.display = 'block';

    const covPctHtml = isNum(rec.senior_debt_coverage_pct)
      ? `<div class="kv-row"><span class="kv-label">Senior Debt Coverage</span><span class="kv-val num-amber">${esc(fmtPct(rec.senior_debt_coverage_pct, 1))}</span></div>`
      : '';

    const scenariosHtml = (Array.isArray(rec.scenarios) && rec.scenarios.length > 0) ? `
      <div style="margin-top:14px;">
        <div style="font-size:12px; font-weight:700; color:var(--cc-text-primary); margin-bottom:8px;">Tranche Recovery Scenarios</div>
        <div class="table-scroll-wrap">
          <table class="tranche-table">
            <thead>
              <tr>
                <th>Tranche</th>
                <th class="num-col">Claim ($M)</th>
                <th class="num-col">Market Px</th>
                <th class="num-col">Floor</th>
                <th class="num-col">Base</th>
                <th class="num-col">Bull</th>
                <th>Asymmetry</th>
              </tr>
            </thead>
            <tbody>
              ${rec.scenarios.map(s => `
                <tr>
                  <td><strong>${esc(s.tranche || 'Tranche')}</strong></td>
                  <td class="num-col">${esc(fmtMoneySafe(s.claim_usd_m, 'USD'))}</td>
                  <td class="num-col">${esc(s.market_px ?? 'n/a')}</td>
                  <td class="num-col num-neg">${esc(s.floor_recovery ?? 'n/a')}</td>
                  <td class="num-col num-pos">${esc(s.base_recovery ?? 'n/a')}</td>
                  <td class="num-col num-blue">${esc(s.bull_recovery ?? 'n/a')}</td>
                  <td>${esc(s.asymmetry || 'n/a')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : '';

    const stepsHtml = (Array.isArray(rec.waterfall_steps) && rec.waterfall_steps.length > 0) ? `
      <div style="margin-top:14px;">
        <div style="font-size:12px; font-weight:700; color:var(--cc-text-primary); margin-bottom:8px;">Priority Recovery Waterfall</div>
        <div class="table-scroll-wrap">
          <table class="tranche-table">
            <thead>
              <tr>
                <th>Step / Valuation Layer</th>
                <th class="num-col">Stress Floor</th>
                <th class="num-col">Base Case</th>
                <th class="num-col">Bull Case</th>
              </tr>
            </thead>
            <tbody>
              ${rec.waterfall_steps.map(st => `
                <tr class="${st.is_highlight ? 'summary-row' : ''}">
                  <td style="font-weight:${st.is_subtotal || st.is_highlight ? '700' : '400'};">${esc(st.step || '')}</td>
                  <td class="num-col num-neg">${esc(st.floor ?? 'n/a')}</td>
                  <td class="num-col num-pos">${esc(st.base ?? 'n/a')}</td>
                  <td class="num-col num-blue">${esc(st.bull ?? 'n/a')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : '';

    const zorenRefPx = isNum(m.price) ? Number(m.price) : 63.5;
    const zorenDeskHtml = m.id === 'zorlu' ? `
      <div class="covenant-item" style="margin-top:14px; background:#ffffff; border-color:var(--cc-border);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <strong style="font-size:13px; color:var(--cc-text-primary);">Interactive ZOREN 2030 NPV &amp; Extension Desk</strong>
          <span style="font-family:var(--cc-mono); font-size:11px; color:var(--cc-text-muted);">Ref: ZOREN 11.00% 2030 @ ${esc(zorenRefPx.toFixed(1))}c</span>
        </div>
        <div class="card-auto-grid" style="margin-bottom:12px;">
          <div class="cs-input-box">
            <label style="font-size:11px; font-weight:700; color:var(--cc-text-secondary); display:block;">Maturity Extension (Yrs): <span id="tab-val-ext">3 Years</span></label>
            <input type="range" id="tab-input-ext" min="1" max="10" step="1" value="3" style="width:100%; margin-top:6px;">
          </div>
          <div class="cs-input-box">
            <label style="font-size:11px; font-weight:700; color:var(--cc-text-secondary); display:block;">Reinstated Coupon (%): <span id="tab-val-cpn">7.00%</span></label>
            <input type="range" id="tab-input-cpn" min="0" max="16" step="0.25" value="7.00" style="width:100%; margin-top:6px;">
          </div>
          <div class="cs-input-box">
            <label style="font-size:11px; font-weight:700; color:var(--cc-text-secondary); display:block;">Exit Yield (%): <span id="tab-val-yld">13.00%</span></label>
            <input type="range" id="tab-input-yld" min="5" max="25" step="0.25" value="13.00" style="width:100%; margin-top:6px;">
          </div>
          <div class="cs-input-box">
            <label style="font-size:11px; font-weight:700; color:var(--cc-text-secondary); display:block;">Principal Haircut (%): <span id="tab-val-cut">0%</span></label>
            <input type="range" id="tab-input-cut" min="0" max="50" step="5" value="0" style="width:100%; margin-top:6px;">
          </div>
        </div>
        <div class="kpi-strip-grid">
          <div class="metric-box"><div class="metric-box-label">Extended Bond NPV</div><div class="metric-box-value val-pos" id="tab-disp-npv">--</div><div class="metric-box-sub" id="tab-disp-npv-sub">--</div></div>
          <div class="metric-box"><div class="metric-box-label">Senior Recovery</div><div class="metric-box-value val-blue" id="tab-disp-rec">--</div><div class="metric-box-sub">Package Value</div></div>
          <div class="metric-box"><div class="metric-box-label">Implied Upside</div><div class="metric-box-value" id="tab-disp-upside">--</div><div class="metric-box-sub" id="tab-disp-upside-sub">--</div></div>
        </div>
      </div>
    ` : '';

    recDiv.innerHTML = `
      <div class="two-col-grid">
        <div class="kv-list">
          <div class="kv-row"><span class="kv-label">Distressed Floor Price</span><span class="kv-val num-neg">${esc(isNum(rec.distressed_floor_px) ? fmtPrice(rec.distressed_floor_px) : 'n/a')}</span></div>
          <div class="kv-row"><span class="kv-label">Base Case Recovery Price</span><span class="kv-val num-pos">${esc(isNum(rec.base_case_px) ? fmtPrice(rec.base_case_px) : 'n/a')}</span></div>
          ${covPctHtml}
          <div class="kv-row"><span class="kv-label">Restructuring Framework</span><span class="kv-val" style="font-family:inherit;">${esc(rec.restructuring_framework || 'n/a')}</span></div>
        </div>
        <div style="font-size:12.5px; color:var(--cc-text-secondary); line-height:1.5;">
          ${esc(rec.thesis || rec.recovery_commentary || 'No recovery narrative recorded.')}
        </div>
      </div>
      ${scenariosHtml}
      ${stepsHtml}
      ${zorenDeskHtml}
    `;

    if (m.id === 'zorlu') {
      ['ext', 'cpn', 'yld', 'cut'].forEach(k => {
        document.getElementById(`tab-input-${k}`)?.addEventListener('input', recalcZorenNpv);
      });
      recalcZorenNpv();
    }
  }

  function recalcZorenNpv() {
    const extEl = document.getElementById('tab-input-ext');
    const cpnEl = document.getElementById('tab-input-cpn');
    const yldEl = document.getElementById('tab-input-yld');
    const cutEl = document.getElementById('tab-input-cut');
    if (!extEl || !cpnEl || !yldEl || !cutEl) return;

    const ext = parseInt(extEl.value || '3', 10);
    const cpn = parseFloat(cpnEl.value || '7');
    const yld = parseFloat(yldEl.value || '13');
    const cut = parseFloat(cutEl.value || '0') / 100.0;

    document.getElementById('tab-val-ext').textContent = `${ext} Years`;
    document.getElementById('tab-val-cpn').textContent = `${cpn.toFixed(2)}%`;
    document.getElementById('tab-val-yld').textContent = `${yld.toFixed(2)}%`;
    document.getElementById('tab-val-cut').textContent = `${(cut * 100).toFixed(0)}%`;

    const n = ext * 2;
    const r = (yld / 100.0) / 2.0;
    const c = (cpn / 100.0) / 2.0;
    let pv = 0;
    for (let i = 1; i <= n; i++) pv += (100 * c) / Math.pow(1 + r, i);
    pv += 100 / Math.pow(1 + r, n);

    const pkg = 100 * (1 - cut) * (pv / 100);
    const mkt = isNum(currentIssuer?.metadata?.price) ? Number(currentIssuer.metadata.price) : 63.5;
    const diff = pkg - mkt;
    const pct = (diff / mkt) * 100;

    document.getElementById('tab-disp-npv').textContent = `${pv.toFixed(1)}c`;
    document.getElementById('tab-disp-npv-sub').textContent = `$${pv.toFixed(2)} per $100 par`;
    document.getElementById('tab-disp-rec').textContent = `${pkg.toFixed(1)}c`;
    const upEl = document.getElementById('tab-disp-upside');
    upEl.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}c`;
    upEl.className = `metric-box-value ${diff >= 0 ? 'val-pos' : 'val-neg'}`;
    document.getElementById('tab-disp-upside-sub').textContent = `${diff >= 0 ? '+' : ''}${pct.toFixed(1)}% vs Secondary Px`;
  }

  // ---------------- SECTION 4: FUNDAMENTAL FLAGS ----------------
  function renderFlagsSection() {
    const contentEl = document.getElementById('issuer-flags-content');
    const countBadge = document.getElementById('jump-flags-count');
    if (!contentEl) return;

    const id = currentIssuer?.metadata?.id;
    const entry = window.CEMBI_FLAGS && window.CEMBI_FLAGS.issuers && id ? window.CEMBI_FLAGS.issuers[id] : null;
    const flags = (entry && Array.isArray(entry.flags)) ? entry.flags : [];

    if (countBadge) {
      if (flags.length > 0) {
        countBadge.textContent = String(flags.length);
        countBadge.style.display = 'inline-block';
      } else {
        countBadge.style.display = 'none';
      }
    }

    if (!window.CEMBI_FLAGS) {
      contentEl.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">Fundamental flags bundle (<code>js/flags_data.js</code>) not yet compiled. Open <a href="flags.html">Flags Dashboard</a> once compiled.</div>`;
      return;
    }

    if (!entry || (entry.direction === 'neutral' && flags.length === 0)) {
      contentEl.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No active improving or deteriorating fundamental flags triggered for ${esc(currentIssuer.metadata?.name || id)}.</div>`;
      return;
    }

    const dir = String(entry.direction || 'neutral').toLowerCase();
    const dirBadgeClass = dir === 'improving' ? 'badge-ig' : (dir === 'deteriorating' ? 'badge-stress' : (dir === 'watch' ? 'badge-hy' : 'badge-sector'));

    contentEl.innerHTML = `
      <div class="flags-summary-bar">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="badge ${dirBadgeClass}" style="text-transform:uppercase;">${esc(dir)}</span>
          ${entry.recommendation ? `<strong style="font-size:13px; color:var(--cc-text-primary);">${esc(entry.recommendation)}</strong>` : ''}
        </div>
        ${isNum(entry.score) ? `<span style="font-family:var(--cc-mono); font-size:12px; font-weight:700; color:var(--cc-text-secondary);">Signal Score: ${esc(entry.score)}</span>` : ''}
      </div>
      ${flags.length ? `
        <div class="flags-grid">
          ${flags.map(fl => {
            const fDir = String(fl.direction || dir).toLowerCase();
            const fBadge = fDir === 'improving' ? 'badge-ig' : (fDir === 'deteriorating' ? 'badge-stress' : 'badge-hy');
            return `
              <div class="flag-card dir-${esc(fDir)}">
                <div class="flag-card-head">
                  <div class="flag-card-title">${esc(fl.title || fl.code || 'Signal')}</div>
                  <span class="badge ${fBadge}">${esc(fl.severity || fDir)}</span>
                </div>
                <div class="flag-metric-line">${esc(fl.metric_label || '')}: ${esc(fl.metric_value ?? 'n/a')}</div>
                <div class="flag-explanation">${esc(fl.explanation || '')}</div>
                <div class="flag-provenance">Period: <strong>${esc(fl.period || 'n/a')}</strong> &bull; Source: ${esc(fl.source || 'Reported filings')}</div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}
    `;
  }

  // ---------------- SECTION 5: LIVING CREDIT VIEW, GUIDANCE & QUESTIONS ----------------
  function renderCreditViewSection() {
    const cv = currentIssuer.credit_view;
    const cvContainer = document.getElementById('living-credit-view-container');

    if (cvContainer) {
      if (!cv) {
        cvContainer.innerHTML = `<div class="company-card"><div style="color:var(--cc-text-muted); font-size:12.5px;">No Living Credit View thesis recorded for this issuer.</div></div>`;
      } else {
        const v = cv.verdict || {};
        const pos = Array.isArray(cv.positives) ? cv.positives : (cv.positives ? [cv.positives] : []);
        const neg = Array.isArray(cv.negatives) ? cv.negatives : (cv.negatives ? [cv.negatives] : []);
        const bg = cv.background || {};

        // Handle recent_drivers as array OR string (e.g. asg)
        const driversList = Array.isArray(cv.recent_drivers)
          ? cv.recent_drivers
          : (typeof cv.recent_drivers === 'string' && cv.recent_drivers.trim() ? [cv.recent_drivers.trim()] : []);

        // Handle catalysts as array of objects OR strings (e.g. asg)
        const catalystsList = Array.isArray(cv.catalysts) ? cv.catalysts : [];

        const stanceLower = String(v.stance || '').toLowerCase();
        const stanceBadgeCls = (stanceLower.includes('overweight') || stanceLower.includes('buy') || stanceLower.includes('improving'))
          ? 'badge-ig'
          : ((stanceLower.includes('underweight') || stanceLower.includes('sell') || stanceLower.includes('distressed')) ? 'badge-stress' : 'badge-hy');

        cvContainer.innerHTML = `
          <div class="company-card">
            <div class="company-card-title">
              <div>
                <span>Living Credit View &amp; Desk Thesis</span>
                <span class="sub">Last Updated: ${esc(cv.last_updated || currentIssuer.metadata?.last_updated || 'n/a')}</span>
              </div>
              <span class="badge ${stanceBadgeCls}">${esc(v.stance || 'Desk View')}</span>
            </div>

            ${v.summary ? `<div class="cv-verdict-box"><strong>Executive Thesis:</strong> ${esc(v.summary)}</div>` : ''}

            <div class="two-col-grid" style="margin-bottom:14px;">
              <div class="cv-pos-box">
                <div class="cv-box-heading">Credit Strengths (Positives)</div>
                ${pos.length ? `<ul class="cv-list">${pos.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '<div style="font-size:12px; color:var(--cc-text-muted);">None listed.</div>'}
              </div>
              <div class="cv-neg-box">
                <div class="cv-box-heading">Credit Risks (Negatives)</div>
                ${neg.length ? `<ul class="cv-list">${neg.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<div style="font-size:12px; color:var(--cc-text-muted);">None listed.</div>'}
              </div>
            </div>

            <div class="two-col-grid" style="margin-bottom:${catalystsList.length ? '14px' : '0'};">
              <div class="cv-subbox">
                <div class="cv-box-heading">Operational Background &amp; Perimeter</div>
                <div style="font-size:12px; color:var(--cc-text-secondary); line-height:1.5; display:flex; flex-direction:column; gap:6px;">
                  ${typeof bg === 'string' ? `<div>${esc(bg)}</div>` : ''}
                  ${bg.business_overview ? `<div><strong>Overview:</strong> ${esc(bg.business_overview)}</div>` : ''}
                  ${bg.asset_perimeter ? `<div><strong>Perimeter:</strong> ${esc(bg.asset_perimeter)}</div>` : ''}
                  ${bg.ownership_governance ? `<div><strong>Governance:</strong> ${esc(bg.ownership_governance)}</div>` : ''}
                </div>
              </div>
              <div class="cv-subbox">
                <div class="cv-box-heading">Recent Drivers &amp; Earnings Pulse</div>
                ${driversList.length
                  ? `<ul class="cv-list">${driversList.map(d => `<li>${esc(typeof d === 'object' && d !== null ? [d.date, d.driver || d.title, d.impact || d.summary].filter(Boolean).join(' — ') : d)}</li>`).join('')}</ul>`
                  : '<div style="font-size:12px; color:var(--cc-text-muted);">No recent drivers recorded.</div>'}
              </div>
            </div>

            ${catalystsList.length ? `
              <div class="cv-subbox">
                <div class="cv-box-heading">Upcoming Catalysts &amp; Milestones</div>
                <div class="card-auto-grid">
                  ${catalystsList.map(c => {
                    if (typeof c === 'string') {
                      return `<div class="catalyst-tile"><div class="catalyst-title">${esc(c)}</div></div>`;
                    }
                    return `
                      <div class="catalyst-tile">
                        <div class="catalyst-date">${esc(c.date || 'TBD')}</div>
                        <div class="catalyst-title">${esc(c.event || c.title || 'Catalyst')}</div>
                        <div class="catalyst-impact">${esc(c.impact || c.credit_impact || '')}</div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }
    }

    // Management Guidance Tracker
    const guides = currentIssuer.management_guidance_tracker || [];
    const gBody = document.getElementById('guidance-tbody');
    if (gBody) {
      if (!guides.length) {
        gBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--cc-text-muted);">No management guidance targets recorded.</td></tr>`;
      } else {
        gBody.innerHTML = guides.map(g => {
          const metricName = g.guidance_metric || g.metric || 'Guidance Target';
          const target = g.management_target || g.guidance_value || 'n/a';
          const runrate = g.current_runrate || g.desk_expectation || 'n/a';
          const status = g.tracking_status || g.status || 'Tracking';
          const variance = g.variance_analysis || g.rationale || '';
          const isPositive = /on track|beating|ahead|met/i.test(status);

          return `
            <tr>
              <td>
                <strong>${esc(metricName)}</strong>
                ${g.revision_highlight ? `<div style="margin-top:4px;"><span class="badge badge-hy">${esc(g.revision_highlight)}</span></div>` : ''}
              </td>
              <td style="font-weight:700; color:var(--cc-amber);">${esc(target)}</td>
              <td>${esc(runrate)}</td>
              <td><span class="badge ${isPositive ? 'badge-ig' : 'badge-hy'}">${esc(status)}</span></td>
              <td style="font-size:11.5px; color:var(--cc-text-secondary);">
                ${esc(variance)}
                ${g.last_guided_source ? `<div style="font-size:10.5px; color:var(--cc-text-muted); margin-top:3px;">Source: ${esc(g.last_guided_source)}</div>` : ''}
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    // Deduplicated Diligence Questions
    const qListEl = document.getElementById('management-questions-list');
    if (qListEl) {
      const topQs = Array.isArray(currentIssuer.management_questions) ? currentIssuer.management_questions : [];
      const cvQs = Array.isArray(currentIssuer.credit_view?.management_questions) ? currentIssuer.credit_view.management_questions : [];
      const seen = new Set();
      const deduped = [];
      [...topQs, ...cvQs].forEach(q => {
        const key = (typeof q === 'object' && q !== null ? (q.question || q.focus_area || '') : String(q)).trim().toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key);
        deduped.push(q);
      });

      if (!deduped.length) {
        qListEl.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No diligence questions recorded.</div>`;
      } else {
        qListEl.innerHTML = `<ol style="padding-left:18px; display:flex; flex-direction:column; gap:10px; font-size:12.5px; color:var(--cc-text-primary); line-height:1.5;">
          ${deduped.map(q => {
            if (typeof q === 'object' && q !== null) {
              return `
                <li>
                  <div>
                    <strong>${esc(q.question || q.focus_area || 'Question')}</strong>
                    ${q.focus_area ? `<span class="badge badge-sector" style="margin-left:6px;">${esc(q.focus_area)}</span>` : ''}
                  </div>
                  ${q.relevance ? `<div style="font-size:11.5px; color:var(--cc-text-secondary); margin-top:2px;"><strong>Relevance:</strong> ${esc(q.relevance)}</div>` : ''}
                  ${q.conviction_trigger ? `<div style="font-size:11.5px; color:var(--cc-blue); margin-top:2px;"><strong>Conviction Trigger:</strong> ${esc(q.conviction_trigger)}</div>` : ''}
                </li>
              `;
            }
            return `<li><strong>${esc(String(q))}</strong></li>`;
          }).join('')}
        </ol>`;
      }
    }

    renderHistoricalCollapsibles();
  }

  function renderHistoricalCollapsibles() {
    const ticker = currentIssuer.metadata?.ticker;
    const histEl = document.getElementById('historical-snapshots-collapsible');
    const histNotesEl = document.getElementById('historical-notes-collapsible');

    // Historical Market Snapshots (sourced only)
    if (histEl) {
      const fromGlobal = (window.CREDIT_HISTORY_DATA && ticker && window.CREDIT_HISTORY_DATA[ticker] && Array.isArray(window.CREDIT_HISTORY_DATA[ticker].snapshots))
        ? window.CREDIT_HISTORY_DATA[ticker].snapshots
        : [];
      const fromIssuer = Array.isArray(currentIssuer.market_history) ? currentIssuer.market_history : [];
      const histData = fromGlobal.concat(fromIssuer).filter(h => h && h.source && h.date);

      if (histData.length > 0) {
        const curr = issuerDefaultCurrency(currentIssuer);
        histEl.innerHTML = `
          <details class="cc-collapsible" style="margin-bottom:16px;">
            <summary>Historical Market &amp; Spread Snapshots (${histData.length} sourced snapshots)</summary>
            <div class="cc-collapsible-body">
              <div class="table-scroll-wrap">
                <table class="history-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Rating</th>
                      <th class="num-col">Price</th>
                      <th class="num-col">YTM</th>
                      <th class="num-col">Spread</th>
                      <th class="num-col">Net Lev</th>
                      <th class="num-col">EBITDA</th>
                      <th class="num-col">FCF</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${histData.map(s => `
                      <tr>
                        <td><strong>${esc(s.date)}</strong></td>
                        <td>${esc(s.rating || 'n/a')}</td>
                        <td class="num-col">${esc(fmtPrice(s.price))}</td>
                        <td class="num-col num-amber">${esc(isNum(s.ytm) ? fmtPct(s.ytm, 2) : 'n/a')}</td>
                        <td class="num-col num-blue">${esc(fmtSpread(s.spread_bp))}</td>
                        <td class="num-col">${esc(fmtRatio(s.net_leverage, 2))}</td>
                        <td class="num-col">${esc(fmtMoneySafe(s.ebitda, curr))}</td>
                        <td class="num-col">${esc(fmtMoneySafe(s.fcf, curr))}</td>
                        <td style="font-size:11px; color:var(--cc-text-muted);">${esc(s.source)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        `;
      } else {
        histEl.innerHTML = '';
      }
    }

    // Historical Notes (summary || content)
    if (histNotesEl) {
      const hNotes = Array.isArray(currentIssuer.historical_notes) ? currentIssuer.historical_notes : [];
      if (hNotes.length > 0) {
        histNotesEl.innerHTML = `
          <details class="cc-collapsible" style="margin-bottom:16px;">
            <summary>Archived Research Notes Timeline (${hNotes.length} entries)</summary>
            <div class="cc-collapsible-body" style="display:flex; flex-direction:column; gap:10px;">
              ${hNotes.map(hn => `
                <div class="covenant-item">
                  <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
                    <strong style="font-size:12.5px; color:var(--cc-text-primary);">${esc(hn.date || '')} &bull; ${esc(hn.title || 'Archived Note')}</strong>
                    <span style="font-size:11px; color:var(--cc-text-muted);">${esc(hn.source || 'Desk Research')}</span>
                  </div>
                  <div style="font-size:12px; color:var(--cc-text-secondary); line-height:1.5;">${esc(hn.summary || hn.content || '')}</div>
                </div>
              `).join('')}
            </div>
          </details>
        `;
      } else {
        histNotesEl.innerHTML = '';
      }
    }
  }

  // ---------------- SECTION 6: NOTES, ANNOTATIONS, NEWS & BROKER AUDIT ----------------
  function renderNotesAndAuditSection() {
    renderUserNotes();
    renderQualitativeFootnotes();
    renderLinkedNews();
    renderBrokerAudit();
  }

  function getUserNotesKey() {
    return 'cembicredit_user_comments_' + currentIssuer.metadata.id;
  }

  function getStoredUserNotes() {
    try {
      const raw = localStorage.getItem(getUserNotesKey());
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function saveStoredUserNotes(notes) {
    localStorage.setItem(getUserNotesKey(), JSON.stringify(notes));
  }

  function selectNoteCategory(cat) {
    currentNoteCategory = cat || 'thesis';
    document.querySelectorAll('#note-cat-chips .note-cat-chip').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cat') === currentNoteCategory);
    });
  }

  function applyNoteTemplate(tpl) {
    if (!tpl || !currentIssuer) return;
    const m = currentIssuer.metadata || {};
    const templates = {
      thesis: `INVESTMENT THESIS (${m.ticker}):\n- Core Driver:\n- Valuation / Spread Cushion:\n- Downside Protection:\n- Key Catalyst:`,
      refi: `REFINANCING & LIQUIDITY AUDIT (${m.ticker}):\n- Nearest Maturity:\n- Available Liquidity:\n- Bank Market Access:\n- FCF Run-Rate:`,
      fcf: `FCF SENSITIVITY (${m.ticker}):\n- Base Case:\n- Downside Scenario:\n- Capex Flexibility:`,
      covenant: `COVENANT REVIEW (${m.ticker}):\n- Incurrence Ceiling:\n- Restricted Payments:\n- Structural Subordination:`,
      call: `MANAGEMENT CALL NOTES (${m.ticker}):\n- Guidance Confirmation:\n- Capital Allocation:\n- Operational Update:`
    };
    const input = document.getElementById('user-note-input');
    if (input && templates[tpl]) input.value = templates[tpl];
  }

  function clearNoteEditor() {
    const input = document.getElementById('user-note-input');
    if (input) input.value = '';
    const tplSelect = document.getElementById('note-template-select');
    if (tplSelect) tplSelect.value = '';
    activeEditingNoteId = null;
    selectNoteCategory('thesis');
    const btn = document.getElementById('btn-save-note');
    if (btn) btn.textContent = 'Save Note';
  }

  function saveUserNote() {
    const input = document.getElementById('user-note-input');
    const text = input ? input.value.trim() : '';
    if (!text) return;
    const notes = getStoredUserNotes();
    let updatedExisting = false;
    if (activeEditingNoteId) {
      const idx = notes.findIndex(n => n.id === activeEditingNoteId);
      if (idx !== -1) {
        notes[idx].text = text;
        notes[idx].category = currentNoteCategory;
        notes[idx].updatedAt = new Date().toISOString();
        updatedExisting = true;
      }
      activeEditingNoteId = null;
      const btn = document.getElementById('btn-save-note');
      if (btn) btn.textContent = 'Save Note';
    }
    if (!updatedExisting) {
      notes.unshift({
        id: 'note_' + Date.now(),
        text,
        category: currentNoteCategory,
        createdAt: new Date().toISOString(),
        pinned: false
      });
    }
    saveStoredUserNotes(notes);
    clearNoteEditor();
    renderUserNotes();
  }

  function renderUserNotes() {
    const notes = getStoredUserNotes();
    const m = currentIssuer.metadata || {};
    const hdr = document.getElementById('notes-issuer-header');
    const cnt = document.getElementById('tab-notes-count');
    const listEl = document.getElementById('user-notes-list');
    if (hdr) hdr.textContent = `${m.name} (${m.ticker})`;
    if (cnt) cnt.textContent = String(notes.length);
    if (!listEl) return;

    if (!notes.length) {
      listEl.innerHTML = `<div style="padding:18px; border:1px dashed var(--cc-border); border-radius:8px; text-align:center; color:var(--cc-text-muted); font-size:12.5px;">No personal notes saved for ${esc(m.name)} yet.</div>`;
      return;
    }

    const sorted = [...notes].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    const catLabels = {
      thesis: 'Thesis',
      risk: 'Risk Flag',
      model: 'Model / Val',
      covenant: 'Covenant',
      mgmt: 'Management',
      action: 'Trade Idea'
    };

    listEl.innerHTML = sorted.map(n => {
      const d = new Date(n.createdAt);
      const dateStr = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      return `
        <div class="user-note-card ${n.pinned ? 'pinned' : ''}">
          <div class="user-note-meta">
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="user-note-tag ${esc(n.category || 'thesis')}">${esc(catLabels[n.category] || 'Thesis')}</span>
              ${n.pinned ? '<span style="font-size:11px; color:var(--cc-amber); font-weight:700;">Pinned</span>' : ''}
            </div>
            <span class="user-note-time">${esc(dateStr)}</span>
          </div>
          <div class="user-note-body">${esc(n.text)}</div>
          <div class="user-note-controls">
            <button type="button" class="user-note-btn" data-pin="${esc(n.id)}">${n.pinned ? 'Unpin' : 'Pin'}</button>
            <button type="button" class="user-note-btn" data-edit="${esc(n.id)}">Edit</button>
            <button type="button" class="user-note-btn delete" data-del="${esc(n.id)}">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-pin]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pin');
        const all = getStoredUserNotes();
        const item = all.find(x => x.id === id);
        if (item) { item.pinned = !item.pinned; saveStoredUserNotes(all); renderUserNotes(); }
      });
    });
    listEl.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit');
        const item = getStoredUserNotes().find(x => x.id === id);
        if (item) {
          document.getElementById('user-note-input').value = item.text;
          selectNoteCategory(item.category);
          activeEditingNoteId = item.id;
          document.getElementById('btn-save-note').textContent = 'Update Note';
        }
      });
    });
    listEl.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del');
        if (activeEditingNoteId === id) clearNoteEditor();
        saveStoredUserNotes(getStoredUserNotes().filter(x => x.id !== id));
        renderUserNotes();
      });
    });
  }

  function exportNotesMarkdown() {
    const notes = getStoredUserNotes();
    const m = currentIssuer.metadata || {};
    if (!notes.length) return;
    let md = `# Credit Research Notes: ${m.name} (${m.ticker})\nCountry: ${m.country} | Sector: ${m.sector} | Rating: ${m.rating}\n\n---\n\n`;
    notes.forEach((n, idx) => {
      md += `### Note ${idx + 1}: ${String(n.category || '').toUpperCase()} ${n.pinned ? '(PINNED)' : ''}\n*${new Date(n.createdAt).toLocaleString()}*\n\n${n.text}\n\n---\n\n`;
    });
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${m.ticker || m.id}_Credit_Notes_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
  }

  function copyNotesToClipboard() {
    const notes = getStoredUserNotes();
    if (!notes.length || !navigator.clipboard) return;
    const m = currentIssuer.metadata || {};
    const txt = `Credit Notes: ${m.name} (${m.ticker})\n\n` + notes.map(n => `[${String(n.category || '').toUpperCase()}] ${n.text}`).join('\n\n');
    navigator.clipboard.writeText(txt).catch(() => {});
  }

  function renderQualitativeFootnotes() {
    const id = currentIssuer.metadata?.id;
    let ann = Array.isArray(currentIssuer.annotations) ? currentIssuer.annotations : [];
    if (!ann.length && id) {
      ann = getAllAnnotations().filter(a => a && a.issuer_id === id);
    }
    const grid = document.getElementById('qual-notes-grid');
    const countEl = document.getElementById('qual-notes-count');
    if (countEl) countEl.textContent = `${ann.length} qualitative notes`;
    if (!grid) return;

    if (!ann.length) {
      grid.innerHTML = `<div style="font-size:12px; color:var(--cc-text-muted);">No qualitative footnotes recorded for this issuer.</div>`;
      return;
    }

    grid.innerHTML = ann.map(a => {
      const body = typeof a.note === 'string' ? a.note : (a.note && a.note.text ? a.note.text : (a.text || ''));
      return `
        <div class="qual-note-card">
          <div class="qual-note-header">
            <span class="qual-note-topic">${esc(a.topic || 'Credit Factor')}</span>
            <span class="qual-note-source">${esc(a.source || 'Filing Diligence')}</span>
          </div>
          <div class="qual-note-body">${esc(body)}</div>
        </div>
      `;
    }).join('');
  }

  function renderLinkedNews() {
    const newsDiv = document.getElementById('issuer-news-list');
    if (!newsDiv) return;
    const id = currentIssuer.metadata?.id;
    const ticker = currentIssuer.metadata?.ticker;
    const allNews = Array.isArray(window.CREDIT_NEWS_DATA) ? window.CREDIT_NEWS_DATA : [];
    const related = allNews.filter(n => n && (
      n.issuer_id === id || n.ticker === ticker || (Array.isArray(n.impacted_issuers) && (n.impacted_issuers.includes(ticker) || n.impacted_issuers.includes(id)))
    ));

    if (!related.length) {
      newsDiv.innerHTML = `<div style="font-size:12.5px; color:var(--cc-text-muted);">No separate news wire items recorded for ${esc(ticker || id)}.</div>`;
      return;
    }

    newsDiv.innerHTML = `<div style="display:flex; flex-direction:column; gap:10px;">
      ${related.map(n => {
        const safeUrl = safeHttpUrl(n.url);
        return `
        <div class="covenant-item">
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
            <strong style="font-size:12.5px; color:var(--cc-amber);">${esc(n.date || '')} &bull; ${esc(n.credit_impact || 'Neutral')}</strong>
            <span style="font-size:11px; color:var(--cc-text-muted);">${esc(n.source || 'News Wire')}</span>
          </div>
          <div style="font-weight:700; font-size:13px; color:var(--cc-text-primary); margin-bottom:4px;">
            ${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(n.headline || '')} &#8599;</a>` : esc(n.headline || '')}
          </div>
          <div style="font-size:12px; color:var(--cc-text-secondary); line-height:1.45;">${esc(n.concise_analysis || n.credit_commentary || '')}</div>
        </div>
      `;
      }).join('')}
    </div>`;
  }

  function renderBrokerAudit() {
    const container = document.getElementById('broker-audit-section');
    if (!container) return;

    const snapshots = (currentIssuer.broker_snapshots || []).filter(s => s && (s.source_document || s.source) && (s.report_date || s.date) && !/consensus sell-side|composite/i.test(s.broker || ''));
    const mistakes = (currentIssuer.analyst_mistakes_caught || []).filter(e => e && (e.source_document || e.source));
    const consensus = (currentIssuer.broker_consensus && currentIssuer.broker_consensus.source) ? currentIssuer.broker_consensus : {};

    if (!snapshots.length && !mistakes.length && !Object.keys(consensus).length) {
      container.innerHTML = `
        <details class="cc-collapsible">
          <summary>Sell-Side Broker Comparison &amp; Error Audit (0 sourced desks)</summary>
          <div class="cc-collapsible-body" style="font-size:12.5px; color:var(--cc-text-muted);">
            No sourced sell-side broker models or analyst discrepancies archived for ${esc(currentIssuer.metadata?.name || '')}.
          </div>
        </details>
      `;
      return;
    }

    const curr = issuerDefaultCurrency(currentIssuer);
    const { audited, latestForecast } = selectLatestPeriods(currentIssuer);
    const targetPeriod = (snapshots[0] && snapshots[0].audited_model && Object.keys(snapshots[0].audited_model)[0])
      || (latestForecast && latestForecast.period)
      || (audited && audited.period)
      || 'Latest';
    const deskRow = (currentIssuer.financials_multi_year || []).find(f => f.period === targetPeriod) || latestForecast || audited || {};

    const mistakesHtml = mistakes.length ? `
      <div style="margin-bottom:14px; display:flex; flex-direction:column; gap:10px;">
        ${mistakes.map(err => `
          <div class="flag-card dir-deteriorating">
            <div class="flag-card-head">
              <div class="flag-card-title">${esc(err.broker || 'Broker')} &bull; ${esc(err.period || targetPeriod)} &bull; ${esc((err.field || 'Metric').toUpperCase())}</div>
              <span class="badge badge-stress">${esc(err.severity || 'AUDIT FLAG')}</span>
            </div>
            <div class="flag-metric-line">
              Stated: ${esc(fmtMoneySafe(err.stated_val, curr))} &rarr; Reconciled: ${esc(fmtMoneySafe(err.reconciled_val, curr))}
            </div>
            <div class="flag-explanation">${esc(err.rationale || '')}</div>
          </div>
        `).join('')}
      </div>
    ` : '';

    const metrics = [
      { key: 'revenue', label: 'Revenue', type: 'money' },
      { key: 'reported_ebitda', label: 'Reported EBITDA', type: 'money' },
      { key: 'calculated_ebitda', alt: 'ebitda', label: 'Calculated Cash EBITDA', type: 'money' },
      { key: 'capex', label: 'Capex', type: 'outflow' },
      { key: 'fcf', label: 'Free Cash Flow (FCF)', type: 'money', highlight: true },
      { key: 'net_debt', label: 'Net Debt', type: 'money' },
      { key: 'net_leverage', label: 'Net Leverage (x)', type: 'ratio' }
    ];

    const tableHtml = `
      <div class="table-scroll-wrap">
        <table class="tranche-table">
          <thead>
            <tr>
              <th>Metric (${esc(targetPeriod)}${curr ? `, ${esc(curr)} M` : ''})</th>
              <th class="num-col">Desk Reported</th>
              <th class="num-col">Consensus</th>
              ${snapshots.map(s => `<th class="num-col">${esc(s.broker)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${metrics.map(r => {
              const deskVal = deskRow[r.key] ?? (r.alt ? deskRow[r.alt] : null);
              const consVal = consensus[r.key] ?? (r.alt ? consensus[r.alt] : null);
              const fmtVal = v => {
                if (!isNum(v)) return 'n/a';
                if (r.type === 'ratio') return fmtRatio(v, 2);
                if (r.type === 'outflow') return fmtOutflowSafe(v, curr);
                return fmtMoneySafe(v, curr);
              };
              const valClass = v => {
                if (!isNum(v)) return 'num-col num-muted';
                if (r.key === 'fcf') return `num-col ${Number(v) < 0 ? 'num-neg' : 'num-pos'}`;
                return 'num-col';
              };
              return `
                <tr class="${r.highlight ? 'summary-row' : ''}">
                  <td><strong>${esc(r.label)}</strong></td>
                  <td class="${valClass(deskVal)}">${esc(fmtVal(deskVal))}</td>
                  <td class="${valClass(consVal)}">${esc(fmtVal(consVal))}</td>
                  ${snapshots.map(s => {
                    const pm = (s.audited_model && s.audited_model[targetPeriod]) || (s.raw_model && s.raw_model[targetPeriod]) || {};
                    const bv = pm[r.key] ?? (r.alt ? pm[r.alt] : null);
                    return `<td class="${valClass(bv)}">${esc(fmtVal(bv))}</td>`;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.innerHTML = `
      <details class="cc-collapsible" open>
        <summary>Sell-Side Broker Comparison &amp; Error Audit (${snapshots.length} desks, ${mistakes.length} flags)</summary>
        <div class="cc-collapsible-body">
          ${mistakesHtml}
          ${tableHtml}
        </div>
      </details>
    `;
  }
})();
