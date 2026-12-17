"use strict";

// Records tab/navigation events to storage.local so we can see, on a real
// phone, what Firefox reports for tabs opened from a home screen shortcut,
// the search widget, or from inside the app. Nothing leaves the device.

const MAX_ENTRIES = 600;

// Query values can contain what the user searched for. Keep only parameter
// names (and a few harmless ones) so a log can be shared without leaking that.
const KEEP_PARAM_VALUES = new Set(["client", "source", "channel", "form", "t", "ia", "ie", "oe"]);

function redact(url) {
  if (!url) return url;
  let u;
  try {
    u = new URL(url);
  } catch (_) {
    return url;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return url;
  for (const key of [...u.searchParams.keys()]) {
    if (!KEEP_PARAM_VALUES.has(key)) u.searchParams.set(key, "*");
  }
  return u.toString();
}

function tabSummary(tab) {
  return {
    tabId: tab.id,
    url: redact(tab.url),
    openerTabId: tab.openerTabId,
    active: tab.active,
    index: tab.index,
    status: tab.status,
    discarded: tab.discarded,
    lastAccessed: tab.lastAccessed,
    incognito: tab.incognito,
  };
}

// Serialize writes: event pages can fire many events at once and a plain
// read-modify-write would drop entries.
let chain = Promise.resolve();
function log(type, data = {}) {
  const entry = { t: Date.now(), type, ...data };
  chain = chain
    .then(async () => {
      const { log: entries = [] } = await browser.storage.local.get("log");
      entries.push(entry);
      if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
      await browser.storage.local.set({ log: entries });
    })
    .catch((e) => console.error("mayfly-diagnostic log failed", e));
  return chain;
}

log("bg-load");

browser.runtime.onStartup.addListener(async () => {
  const tabs = await browser.tabs.query({});
  log("startup", { tabCount: tabs.length, tabs: tabs.map(tabSummary) });
});

browser.runtime.onInstalled.addListener((details) => {
  log("installed", { reason: details.reason });
});

browser.tabs.onCreated.addListener((tab) => {
  log("tab-created", tabSummary(tab));
});

browser.tabs.onUpdated.addListener((tabId, change) => {
  if (!("url" in change) && !("status" in change)) return;
  log("tab-updated", { tabId, url: redact(change.url), status: change.status });
});

browser.tabs.onActivated.addListener((info) => {
  log("tab-activated", { tabId: info.tabId, previousTabId: info.previousTabId });
});

browser.tabs.onRemoved.addListener((tabId, info) => {
  log("tab-removed", { tabId, isWindowClosing: info.isWindowClosing });
});

browser.webNavigation.onBeforeNavigate.addListener((d) => {
  if (d.frameId !== 0) return;
  log("nav-before", { tabId: d.tabId, url: redact(d.url) });
});

browser.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId !== 0) return;
  log("nav-committed", {
    tabId: d.tabId,
    url: redact(d.url),
    transitionType: d.transitionType,
    transitionQualifiers: d.transitionQualifiers,
  });
});

browser.webNavigation.onCreatedNavigationTarget.addListener((d) => {
  log("nav-new-target", { sourceTabId: d.sourceTabId, tabId: d.tabId, url: redact(d.url) });
});

// After a page is hidden (Firefox may have gone to the background), check
// whether this background script keeps running, so we know if Mayfly can
// close tabs while Firefox is in the background.
const ALIVE_CHECK_SECONDS = [2, 10, 30, 90];
let aliveTimers = [];
function scheduleAliveChecks(tabId) {
  aliveTimers.forEach(clearTimeout);
  const hiddenAt = Date.now();
  aliveTimers = ALIVE_CHECK_SECONDS.map((sec) =>
    setTimeout(() => {
      log("alive-after-hidden", { tabId, sec, actualMs: Date.now() - hiddenAt });
    }, sec * 1000)
  );
}

browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || typeof msg !== "object") return;
  if (msg.kind === "page" && sender.tab) {
    if (msg.event === "visibility" && msg.visibility === "hidden") {
      scheduleAliveChecks(sender.tab.id);
    }
    log("page-" + String(msg.event), {
      tabId: sender.tab.id,
      visibility: msg.visibility,
      referrerOrigin: msg.referrerOrigin,
      persisted: msg.persisted,
    });
  } else if (msg.kind === "note" && typeof msg.text === "string") {
    return log("note", { text: msg.text.slice(0, 200) });
  } else if (msg.kind === "snapshot") {
    return browser.tabs.query({}).then((tabs) =>
      log("snapshot", { tabCount: tabs.length, tabs: tabs.map(tabSummary) })
    );
  }
});
