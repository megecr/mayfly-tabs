"use strict";

/* global MayflyCore */

// Mayfly Tabs background script (event page).
//
// It watches new tabs, decides which ones are throwaway ("temporary") and
// closes them shortly after Firefox goes to the background or when another
// tab is selected. Nothing leaves the device: no network requests, and all
// state lives in browser storage.
//
// Firefox may unload this page when idle, so runtime state is kept in
// storage.session (cleared when Firefox restarts, like tab ids) and every
// handler goes through `update()`, which runs them one at a time.

const core = MayflyCore;
const MAX_VIS_EVENTS = 20;

const EMPTY_STATE = () => ({
  vis: [], // visibility reports [{ t, visible, tabId }], oldest first
  candidates: {}, // tabId -> { awayMs, sawHome }: new tabs still being judged
  seen: {}, // tabId -> true: tabs that already showed a web page
  temp: {}, // tabId -> { reason, since, url }: throwaway tabs
});

// ---------------------------------------------------------------- storage

let queue = Promise.resolve();

// Runs fn(state) after all earlier updates, then saves the state.
function update(fn) {
  const run = queue.then(async () => {
    const { state = EMPTY_STATE() } = await browser.storage.session.get("state");
    const result = await fn(state);
    await browser.storage.session.set({ state });
    return result;
  });
  queue = run.catch((e) => console.error("Mayfly Tabs:", e));
  return run;
}

// ---------------------------------------------------------------- debug log

// A short record of Mayfly's decisions, shown under "Troubleshooting" in
// the settings so users can include it in bug reports. Only site names are
// stored, never full addresses. It stays on the device.
const MAX_DEBUG_ENTRIES = 300;
let debugQueue = Promise.resolve();

function urlKind(url) {
  if (!url) return "none";
  if (url === "about:blank") return "blank";
  if (core.isHomeUrl(url)) return "home";
  if (core.isWebUrl(url)) return core.hostOf(url);
  return "other";
}

function dbg(event, data = {}) {
  const entry = { t: Date.now(), event, ...data };
  debugQueue = debugQueue
    .then(async () => {
      const { debugLog = [] } = await browser.storage.local.get("debugLog");
      debugLog.push(entry);
      if (debugLog.length > MAX_DEBUG_ENTRIES) debugLog.splice(0, debugLog.length - MAX_DEBUG_ENTRIES);
      await browser.storage.local.set({ debugLog });
    })
    .catch(() => {});
}

async function getSettings() {
  const { settings } = await browser.storage.local.get("settings");
  return Object.assign({}, core.DEFAULT_SETTINGS, settings);
}

// URLs of throwaway tabs are also kept in storage.local, keyed by tab id,
// so that if Firefox is closed before Mayfly could close them, they can be
// recognized and closed when Firefox restores them.
async function saveTempUrls(state) {
  const tempUrls = {};
  for (const [id, info] of Object.entries(state.temp)) tempUrls[id] = info.url;
  await browser.storage.local.set({ tempUrls });
}

// ---------------------------------------------------------------- closing

let closeTimer = null;

function cancelCloseTimer() {
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = null;
}

function scheduleCloseTimer() {
  cancelCloseTimer();
  closeTimer = setTimeout(() => {
    closeTimer = null;
    update(async (state) => {
      const last = state.vis[state.vis.length - 1];
      // Only close if Firefox is still showing no page.
      if (!last || last.visible) return [];
      const ids = closeTemp(state, null);
      dbg("close-background", { tabs: ids });
      return ids;
    }).then(removeTabs);
  }, core.CLOSE_DELAY_MS);
}

// Lists throwaway tabs to close (all but keepTabId). The caller removes
// them with removeTabs() outside the update queue; tabs.onRemoved then
// forgets them.
function closeTemp(state, keepTabId) {
  const ids = Object.keys(state.temp)
    .map(Number)
    .filter((id) => id !== keepTabId);
  return ids;
}

async function removeTabs(ids) {
  if (!ids || ids.length === 0) return;
  try {
    await browser.tabs.remove(ids);
  } catch (e) {
    // A tab may already be gone; remove the rest one by one.
    for (const id of ids) await browser.tabs.remove(id).catch(() => {});
  }
}

function markTemp(state, tabId, reason, url) {
  state.temp[tabId] = { reason, since: Date.now(), url };
  state.seen[tabId] = true;
  delete state.candidates[tabId];
}

function lastVisibleTabId(state) {
  const last = state.vis[state.vis.length - 1];
  return last && last.visible ? last.tabId : null;
}

// ---------------------------------------------------------------- events

// Visibility reports from content scripts and Mayfly's own pages.
function onVisibility(visible, tabId, t) {
  dbg(visible ? "visible" : "hidden", { tab: tabId });
  return update(async (state) => {
    state.vis.push({ t, visible, tabId });
    state.vis.sort((a, b) => a.t - b.t);
    if (state.vis.length > MAX_VIS_EVENTS) state.vis.splice(0, state.vis.length - MAX_VIS_EVENTS);

    if (visible) cancelCloseTimer();
    else if (Object.keys(state.temp).length > 0) scheduleCloseTimer();
  });
}

browser.tabs.onActivated.addListener(({ tabId }) => {
  cancelCloseTimer();
  const now = Date.now();
  update(async (state) => {
    // Selecting any other tab ends the throwaway tabs.
    const toClose = closeTemp(state, tabId);

    const tab = await browser.tabs.get(tabId).catch(() => null);
    if (tab && core.shouldRememberAsLastShown(tab.url)) await browser.storage.local.set({ lastActiveUrl: tab.url });

    // Only a brand-new, still blank tab can be a shortcut or widget tab.
    // An existing tab (even one on the home page) is never judged.
    const watch = Boolean(tab && tab.url === "about:blank" && !state.seen[tabId] && !state.temp[tabId]);
    const awayMs = core.awayMsAt(state.vis, now);
    if (watch) state.candidates[tabId] = { awayMs, sawHome: false };
    dbg("activated", {
      tab: tabId,
      url: urlKind(tab && tab.url),
      seen: Boolean(state.seen[tabId]),
      watch,
      awayMs: Number.isFinite(awayMs) ? awayMs : "start",
      closing: toClose,
    });
    return toClose;
  }).then(removeTabs);
});

browser.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return;
  const { tabId, url } = details;
  const qualifiers = details.transitionQualifiers || [];

  Promise.all([getSettings(), browser.storage.local.get("leftovers")]).then(([settings, { leftovers = [] }]) =>
    update(async (state) => {
      // A restored tab that was a throwaway tab when Firefox stopped.
      if (qualifiers.includes("forward_back") && leftovers.some((e) => core.sameUrl(e.url, url))) {
        dbg("close-leftover", { tab: tabId, url: urlKind(url) });
        await browser.storage.local.set({ leftovers: leftovers.filter((e) => !core.sameUrl(e.url, url)) });
        return [tabId];
      }

      if (state.temp[tabId]) {
        if (core.isWebUrl(url)) state.temp[tabId].url = url;
        await saveTempUrls(state);
        return [];
      }

      const candidate = state.candidates[tabId];
      if (candidate) {
        const result = core.classifyNavigation(candidate, { url, qualifiers }, settings);
        dbg("judge", {
          tab: tabId,
          url: urlKind(url),
          q: qualifiers,
          awayMs: Number.isFinite(candidate.awayMs) ? candidate.awayMs : "start",
          sawHome: candidate.sawHome,
          decision: result.decision,
          reason: result.reason,
        });
        if (result.decision === "wait") {
          if (result.sawHome) candidate.sawHome = true;
        } else if (result.decision === "temporary") {
          markTemp(state, tabId, result.reason, url);
          await saveTempUrls(state);
        } else {
          delete state.candidates[tabId];
          if (core.isWebUrl(url)) state.seen[tabId] = true;
        }
        return [];
      }

      // A link opened in a new background tab from a throwaway tab is
      // throwaway too (for example a search result opened in a new tab).
      if (core.isWebUrl(url) && !state.seen[tabId] && !qualifiers.includes("forward_back")) {
        const source = lastVisibleTabId(state);
        if (source !== null && state.temp[source] && source !== tabId && !core.siteInList(url, settings.neverSites)) {
          markTemp(state, tabId, "opened-from-temporary", url);
          await saveTempUrls(state);
          return [];
        }
      }

      if (core.isWebUrl(url) && !state.seen[tabId]) {
        dbg("nav-unwatched", { tab: tabId, url: urlKind(url), q: qualifiers });
      }
      if (core.isWebUrl(url)) state.seen[tabId] = true;
      return [];
    })
  ).then(removeTabs);
});

// Keeps the URL of the selected tab, so that after a cold start we can tell
// a restored tab from a page opened by a shortcut.
browser.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.url && tab.active && core.shouldRememberAsLastShown(change.url)) {
    browser.storage.local.set({ lastActiveUrl: change.url });
  }
});

browser.tabs.onRemoved.addListener((tabId) => {
  update(async (state) => {
    const temp = state.temp[tabId];
    delete state.temp[tabId];
    delete state.candidates[tabId];
    delete state.seen[tabId];
    if (temp) {
      await saveTempUrls(state);
      // If the closed throwaway tab was the last page shown (for example it
      // was the only tab), forget it, or a later cold start from the same
      // shortcut would look like Firefox restoring it.
      const { lastActiveUrl } = await browser.storage.local.get("lastActiveUrl");
      if (core.sameUrl(lastActiveUrl, temp.url)) await browser.storage.local.remove("lastActiveUrl");
    }
  });
});

browser.runtime.onStartup.addListener(async () => {
  const now = Date.now();
  const stored = await browser.storage.local.get(["tempUrls", "leftovers", "lastActiveUrl"]);
  const leftovers = core.mergeLeftovers(stored.leftovers, Object.values(stored.tempUrls || {}), now);
  await browser.storage.local.set({ leftovers, tempUrls: {} });

  const settings = await getSettings();
  const tabs = await browser.tabs.query({});
  dbg("startup", {
    tabs: tabs.map((tab) => ({ tab: tab.id, url: urlKind(tab.url), active: tab.active })),
    lastActive: urlKind(stored.lastActiveUrl),
    leftovers: leftovers.length,
  });
  const toClose = await update(async (state) => {
    const ids = [];
    for (const tab of tabs) {
      if (leftovers.some((e) => core.sameUrl(e.url, tab.url))) {
        ids.push(tab.id);
        continue;
      }
      if (!tab.active) continue;
      if (core.isHomeUrl(tab.url)) {
        // Started on the home page: a search now likely came from the widget.
        state.candidates[tab.id] = { awayMs: Infinity, sawHome: true };
      } else if (core.openedFromOutsideAtStartup(tab.url, stored.lastActiveUrl)) {
        // Firefox started on a page other than the one it was showing
        // last: it was opened from a shortcut or another app.
        const result = core.classifyNavigation({ awayMs: Infinity, sawHome: false }, { url: tab.url }, settings);
        dbg("judge-startup", { tab: tab.id, url: urlKind(tab.url), decision: result.decision, reason: result.reason });
        if (result.decision === "temporary") markTemp(state, tab.id, result.reason, tab.url);
      }
    }
    await saveTempUrls(state);
    return ids;
  });
  if (toClose.length > 0) {
    const remaining = leftovers.filter((e) => !tabs.some((t) => toClose.includes(t.id) && core.sameUrl(e.url, t.url)));
    await browser.storage.local.set({ leftovers: remaining });
    await removeTabs(toClose);
  }
});

// ---------------------------------------------------------------- messages

browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || typeof msg !== "object" || sender.id !== browser.runtime.id) return;

  switch (msg.type) {
    case "visibility": {
      const t = Number.isFinite(msg.t) ? msg.t : Date.now();
      const tabId = sender.tab ? sender.tab.id : null;
      onVisibility(Boolean(msg.visible), tabId, t);
      return;
    }

    case "get-tab-status":
      return update(async (state) => {
        const info = state.temp[msg.tabId];
        return info ? { temporary: true, reason: info.reason } : { temporary: false };
      });

    case "set-temporary":
      return update(async (state) => {
        if (!Number.isInteger(msg.tabId)) return { ok: false };
        if (msg.temporary) {
          const tab = await browser.tabs.get(msg.tabId).catch(() => null);
          if (!tab) return { ok: false };
          markTemp(state, msg.tabId, "manual", tab.url);
        } else {
          delete state.temp[msg.tabId];
          state.seen[msg.tabId] = true;
        }
        await saveTempUrls(state);
        return { ok: true };
      });
  }
});

dbg("load", { version: browser.runtime.getManifest().version });
