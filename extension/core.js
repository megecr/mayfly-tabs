"use strict";

// Pure decision logic for Mayfly Tabs. No browser APIs here, so it can be
// unit tested with Node (see tests/core.test.js). The rules come from what
// Firefox for Android actually reports; see docs/android-findings.md.

(function (root) {
  // A new tab opened straight to a web page while Firefox was not showing
  // any page for at least this long came from outside (home screen shortcut
  // or another app).
  const SHORTCUT_MIN_AWAY_MS = 500;

  // A new tab that starts on the home page and then searches is treated as
  // a search widget tab only if Firefox was away at least this long. Opening
  // the tab list also hides the page, so a shorter limit would catch normal
  // in-app tabs.
  const WIDGET_MIN_AWAY_MS = 15000;

  // How long after Firefox goes to the background throwaway tabs are closed.
  const CLOSE_DELAY_MS = 10000;

  const HOME_URLS = new Set(["about:home", "about:newtab", "about:privatebrowsing"]);

  const DEFAULT_SETTINGS = Object.freeze({
    shortcuts: true,
    widget: true,
    alwaysSites: [],
    neverSites: [],
  });

  function isWebUrl(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url);
  }

  function isHomeUrl(url) {
    return HOME_URLS.has(url);
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    } catch (_) {
      return "";
    }
  }

  // Turns what a user typed ("BBC.com", "https://www.bbc.com/news") into a
  // bare host ("bbc.com"), or null if it is not a site.
  function normalizeSite(input) {
    if (typeof input !== "string") return null;
    let text = input.trim().toLowerCase();
    if (!text) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = "https://" + text;
    let host;
    try {
      const u = new URL(text);
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      host = u.hostname.replace(/^www\./, "");
    } catch (_) {
      return null;
    }
    if (!host || (!host.includes(".") && host !== "localhost")) return null;
    if (!/^[a-z0-9.-]+$/.test(host) || host.startsWith(".") || host.endsWith(".")) return null;
    return host;
  }

  // True if the URL's site is in the list, subdomains included:
  // "bbc.com" matches bbc.com, www.bbc.com and news.bbc.com.
  function siteInList(url, list) {
    const host = hostOf(url);
    if (!host || !Array.isArray(list)) return false;
    return list.some((site) => host === site || host.endsWith("." + site));
  }

  // How long Firefox had shown no page at time t. `events` are visibility
  // reports sorted by time: { t, visible }. No report at all means Firefox
  // just started, so it was away.
  function awayMsAt(events, t) {
    let last = null;
    for (const e of events) {
      if (e.t <= t) last = e;
      else break;
    }
    if (!last) return Infinity;
    return last.visible ? 0 : t - last.t;
  }

  // Decides what a navigation means for a new tab we are watching.
  // candidate: { awayMs, sawHome }  nav: { url, qualifiers }
  // Returns { decision: "wait" | "temporary" | "normal", reason, sawHome? }.
  function classifyNavigation(candidate, nav, settings) {
    const s = Object.assign({}, DEFAULT_SETTINGS, settings);
    const url = nav.url;
    const qualifiers = nav.qualifiers || [];

    if (qualifiers.includes("forward_back")) return { decision: "normal", reason: "restored" };
    if (url === "about:blank") return { decision: "wait" };
    if (isHomeUrl(url)) return { decision: "wait", sawHome: true };
    if (!isWebUrl(url)) return { decision: "normal", reason: "other" };

    if (siteInList(url, s.neverSites)) return { decision: "normal", reason: "never-site" };
    if (siteInList(url, s.alwaysSites)) return { decision: "temporary", reason: "always-site" };

    if (!candidate.sawHome) {
      if (s.shortcuts && candidate.awayMs >= SHORTCUT_MIN_AWAY_MS) {
        return { decision: "temporary", reason: "shortcut" };
      }
      return { decision: "normal", reason: "in-app" };
    }
    if (s.widget && candidate.awayMs >= WIDGET_MIN_AWAY_MS) {
      return { decision: "temporary", reason: "widget" };
    }
    return { decision: "normal", reason: "in-app" };
  }

  // Compares URLs ignoring the #fragment, which pages change freely.
  function sameUrl(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    return a.split("#")[0] === b.split("#")[0];
  }

  // After a cold start Firefox shows either the tab it showed last
  // (restored) or a page opened by a shortcut. `lastShownUrl` is any kind of
  // address (web page, home page, Mayfly's own pages), so that a closed
  // throwaway tab is not mistaken for the last page shown.
  function openedFromOutsideAtStartup(url, lastShownUrl) {
    return isWebUrl(url) && !sameUrl(url, lastShownUrl);
  }

  // The blank page every new tab starts on says nothing about what the
  // user saw, so it is not remembered.
  function shouldRememberAsLastShown(url) {
    return typeof url === "string" && url !== "" && url !== "about:blank";
  }

  // Merges saved URLs of throwaway tabs that were still open when Firefox
  // stopped. Keeps the newest `max`, drops entries older than `maxAgeMs`.
  function mergeLeftovers(existing, urls, now, max = 50, maxAgeMs = 7 * 24 * 3600 * 1000) {
    const merged = (existing || []).filter((e) => now - e.t <= maxAgeMs);
    for (const url of urls) {
      if (isWebUrl(url) && !merged.some((e) => sameUrl(e.url, url))) merged.push({ url, t: now });
    }
    return merged.slice(-max);
  }

  const api = {
    SHORTCUT_MIN_AWAY_MS,
    WIDGET_MIN_AWAY_MS,
    CLOSE_DELAY_MS,
    DEFAULT_SETTINGS,
    isWebUrl,
    isHomeUrl,
    hostOf,
    normalizeSite,
    siteInList,
    awayMsAt,
    classifyNavigation,
    sameUrl,
    openedFromOutsideAtStartup,
    shouldRememberAsLastShown,
    mergeLeftovers,
  };

  root.MayflyCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
