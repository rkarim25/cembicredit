/* js/formatters.js — Shared institutional formatting, currency/sign safety, period resolution & gating helpers.
   Exposes window.CEMBIFormat (zero external dependencies). */
(function (global) {
  "use strict";

  const SYMBOL_MAP = {
    USD: "$",
    EUR: "€",
    GBP: "£"
  };

  function isMissing(val) {
    return val === null || val === undefined || val === "" || Number.isNaN(Number(val)) || !Number.isFinite(Number(val));
  }

  function currencySymbol(code) {
    if (code === null || code === undefined) return "";
    const c = String(code).trim().toUpperCase();
    if (!c) return "";
    return Object.prototype.hasOwnProperty.call(SYMBOL_MAP, c) ? SYMBOL_MAP[c] : c + " ";
  }

  function formatMoney(val, currency, decimals = 1, suffix = "M") {
    if (isMissing(val)) return "n/a";
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    const abs = Math.abs(n);
    const numStr = decimals != null
      ? abs.toFixed(decimals)
      : abs.toLocaleString(undefined, { maximumFractionDigits: 1 });
    const roundedZero = Number(String(numStr).replace(/,/g, "")) === 0;
    const neg = n < 0 && !roundedZero;
    const sym = currencySymbol(currency);
    const sfx = suffix == null ? "" : String(suffix);
    return (neg ? "-" : "") + sym + numStr + sfx;
  }

  function formatOutflow(val, currency, decimals = 1, suffix = "M") {
    if (isMissing(val)) return "n/a";
    const abs = Math.abs(Number(val));
    if (abs < 1e-9) return formatMoney(0, currency, decimals, suffix);
    return formatMoney(-abs, currency, decimals, suffix);
  }

  function formatDelta(val, currency, decimals = 1, suffix = "M") {
    if (isMissing(val)) return "n/a";
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    const formatted = formatMoney(n, currency, decimals, suffix);
    if (n > 0) return "+" + formatted;
    return formatted;
  }

  function formatPct(val, decimals = 1) {
    if (isMissing(val)) return "n/a";
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    const d = decimals == null ? 1 : decimals;
    let s = n.toFixed(d);
    if (Number(s) === 0) s = (0).toFixed(d);
    return s + "%";
  }

  function formatRatio(val, decimals = 2, suffix = "x") {
    if (isMissing(val)) return "n/a";
    let n = Number(val);
    if (Math.abs(n) < 1e-9) n = 0;
    const d = decimals == null ? 2 : decimals;
    let s = n.toFixed(d);
    if (Number(s) === 0) s = (0).toFixed(d);
    return s + (suffix == null ? "x" : suffix);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isForecastPeriod(period) {
    if (!period) return false;
    const p = String(period).trim();
    return /E$/i.test(p) || /\bE\b/i.test(p);
  }

  function parseAnnualYear(period) {
    if (!period) return null;
    const p = String(period).trim();
    if (isForecastPeriod(p)) return null;
    let m = p.match(/^(\d{4})A$/i);
    if (m) return Number(m[1]);
    m = p.match(/^FY[-_ ]?(\d{4})$/i);
    if (m) return Number(m[1]);
    m = p.match(/^FY[-_ ]?(\d{2})$/i);
    if (m) return 2000 + Number(m[1]);
    return null;
  }

  function parseInterimScore(period) {
    if (!period) return null;
    const p = String(period).trim();
    if (isForecastPeriod(p) || parseAnnualYear(p) !== null) return null;

    let m;
    if ((m = p.match(/^LTM[-_ ]?(?:([1-4])Q|Q([1-4]))[-_ ]?(\d{2}|\d{4})$/i))) {
      const q = Number(m[1] || m[2]);
      const yr = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return yr * 100 + (q * 18 + 2);
    }
    if ((m = p.match(/^LTM[-_ ]?(?:([12])H|H([12]))[-_ ]?(\d{2}|\d{4})$/i))) {
      const h = Number(m[1] || m[2]);
      const yr = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return yr * 100 + (h === 1 ? 38 : 80);
    }
    if ((m = p.match(/^LTM[-_ ]?(\d+)M[-_ ]?(\d{2}|\d{4})$/i))) {
      const months = Number(m[1]);
      const yr = m[2].length === 4 ? Number(m[2]) : 2000 + Number(m[2]);
      return yr * 100 + months * 6 + 2;
    }
    if ((m = p.match(/^(?:LTM[-_ ]?(\d{2})|(\d)Q(\d{2})[-_ ]LTM|LTM[-_ ]?(\d{4}))$/i))) {
      const yr = m[4] ? Number(m[4]) : 2000 + Number(m[1] || m[3]);
      return yr * 100 + 85;
    }
    if ((m = p.match(/^(\d+)M(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i))) {
      const months = Number(m[1]);
      const yr = m[2].length === 4 ? Number(m[2]) : 2000 + Number(m[2]);
      if (months === 9) return yr * 100 + 55;
      if (months === 6) return yr * 100 + 35;
      if (months === 3) return yr * 100 + 15;
      return yr * 100 + months * 6 + 1;
    }
    if ((m = p.match(/^(?:H([12])|([12])H)(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i))) {
      const h = Number(m[1] || m[2]);
      const yr = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      return yr * 100 + (h === 1 ? 35 : 75);
    }
    if ((m = p.match(/^(?:Q([1-4])|([1-4])Q)(?:[-_ ]?FY)?[-_ ]?(\d{2}|\d{4})$/i))) {
      const q = Number(m[1] || m[2]);
      const yr = m[3].length === 4 ? Number(m[3]) : 2000 + Number(m[3]);
      const qMap = { 1: 15, 2: 30, 3: 50, 4: 70 };
      return yr * 100 + (qMap[q] || q * 18);
    }
    return 1;
  }

  function parsePeriodRank(period) {
    if (!period) return 0;
    const p = String(period).trim();
    const annYr = parseAnnualYear(p);
    if (annYr !== null) return annYr * 100 + 90;
    const fc = p.match(/^(\d{4})E$/i) || p.match(/^FY[-_ ]?(\d{2,4})E$/i);
    if (fc) {
      const yr = fc[1].length === 4 ? Number(fc[1]) : 2000 + Number(fc[1]);
      return yr * 100 + 95;
    }
    const sc = parseInterimScore(p);
    if (sc !== null && sc > 1) return sc;
    return isForecastPeriod(p) ? 999999 : 0;
  }

  function comparePeriods(a, b) {
    const ra = parsePeriodRank(a);
    const rb = parsePeriodRank(b);
    if (ra !== rb) return ra - rb;
    return String(a || "").localeCompare(String(b || ""));
  }

  function latestReportedRow(issuer) {
    const rows = (issuer && Array.isArray(issuer.financials_multi_year)) ? issuer.financials_multi_year : [];
    let bestAnnual = null;
    let bestAnnualYr = -Infinity;
    let bestInterim = null;
    let bestInterimScore = -Infinity;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.period) continue;
      const yr = parseAnnualYear(r.period);
      if (yr !== null) {
        if (yr >= bestAnnualYr) {
          bestAnnualYr = yr;
          bestAnnual = r;
        }
        continue;
      }
      const score = parseInterimScore(r.period);
      if (score !== null && score >= bestInterimScore) {
        bestInterimScore = score;
        bestInterim = r;
      }
    }

    if (bestAnnual && bestInterim) {
      const annualRank = bestAnnualYr * 100 + 90;
      if (bestInterimScore <= annualRank) {
        bestInterim = null;
      }
    }

    const primary = bestAnnual || bestInterim || null;
    const m = (issuer && issuer.metadata) ? issuer.metadata : {};
    const currency = (primary && primary.currency)
      || (bestInterim && bestInterim.currency)
      || m.financials_currency
      || null;

    return {
      annual: bestAnnual,
      interim: bestInterim,
      primary: primary,
      period: primary ? primary.period : null,
      interimPeriod: bestInterim ? bestInterim.period : null,
      currency: currency
    };
  }

  function notionUrl(notionId) {
    if (!notionId) return null;
    const raw = String(notionId).trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    const clean = raw.replace(/-/g, "");
    if (!clean) return null;
    return "https://www.notion.so/" + clean;
  }

  function isModelVerified(issuer, manifest) {
    if (!issuer) return false;
    const m = issuer.metadata || issuer;
    if (m.model_verified === true || issuer.model_verified === true) return true;
    const id = issuer.id || m.id;
    if (manifest && manifest.issuers && id && manifest.issuers[id] && manifest.issuers[id].verified === true) {
      return true;
    }
    return false;
  }

  function modelDownloadUrl(issuer, manifest) {
    if (!isModelVerified(issuer, manifest)) return null;
    const m = issuer.metadata || issuer;
    const id = issuer.id || m.id;
    const mf = issuer.model_file
      || m.model_file
      || (manifest && manifest.issuers && id && manifest.issuers[id] && manifest.issuers[id].model_file)
      || null;
    if (!mf) return null;
    const clean = String(mf).replace(/^\/+/, "").replace(/^models\//i, "");
    return clean ? "models/" + clean : null;
  }

  function issuerType(issuerOrMeta) {
    const m = (issuerOrMeta && issuerOrMeta.metadata) ? issuerOrMeta.metadata : (issuerOrMeta || {});
    const t = String(m.type || m.model_type || "").trim().toLowerCase();
    return t === "bank" ? "bank" : "corp";
  }

  global.CEMBIFormat = {
    currencySymbol: currencySymbol,
    formatMoney: formatMoney,
    formatOutflow: formatOutflow,
    formatDelta: formatDelta,
    formatPct: formatPct,
    formatRatio: formatRatio,
    escapeHtml: escapeHtml,
    parsePeriodRank: parsePeriodRank,
    comparePeriods: comparePeriods,
    latestReportedRow: latestReportedRow,
    notionUrl: notionUrl,
    isModelVerified: isModelVerified,
    modelDownloadUrl: modelDownloadUrl,
    issuerType: issuerType
  };
})(window);
