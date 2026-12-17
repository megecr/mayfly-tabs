"use strict";

/* global MayflyCore, t */

const core = MayflyCore;
let settings = null;

async function load() {
  const { settings: stored } = await browser.storage.local.get("settings");
  settings = Object.assign({}, core.DEFAULT_SETTINGS, stored);
  settings.alwaysSites = [...settings.alwaysSites];
  settings.neverSites = [...settings.neverSites];
}

function save() {
  return browser.storage.local.set({ settings });
}

function renderList(name) {
  const ul = document.getElementById(name);
  ul.replaceChildren();
  if (settings[name].length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = t("emptyList");
    ul.append(li);
    return;
  }
  for (const site of settings[name]) {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = site;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "✕";
    remove.setAttribute("aria-label", t("removeSite", site));
    remove.addEventListener("click", async () => {
      settings[name] = settings[name].filter((s) => s !== site);
      await save();
      renderList(name);
    });
    li.append(label, remove);
    ul.append(li);
  }
}

function render() {
  document.getElementById("shortcuts").checked = settings.shortcuts;
  document.getElementById("widget").checked = settings.widget;
  renderList("alwaysSites");
  renderList("neverSites");
}

for (const id of ["shortcuts", "widget"]) {
  document.getElementById(id).addEventListener("change", async (e) => {
    settings[id] = e.target.checked;
    await save();
  });
}

for (const form of document.querySelectorAll("form[data-list]")) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.dataset.list;
    const other = name === "alwaysSites" ? "neverSites" : "alwaysSites";
    const input = form.querySelector("input");
    const error = document.querySelector(`[data-error="${name}"]`);
    const site = core.normalizeSite(input.value);

    if (!site) {
      error.textContent = t("errorInvalidSite");
      return;
    }
    error.textContent = "";
    if (!settings[name].includes(site)) settings[name].push(site);
    // A site can be in only one list.
    settings[other] = settings[other].filter((s) => s !== site);
    await save();
    input.value = "";
    renderList(name);
    renderList(other);
  });
}

// ---------------------------------------------------------------- current tab

// When this page is opened from the add-on menu, the selected tab is the web
// page the user was looking at. When it is opened as a tab of its own, the
// selected tab is this page, and the card stays hidden.

const REASON_KEYS = {
  shortcut: "reasonShortcut",
  widget: "reasonWidget",
  "always-site": "reasonAlwaysSite",
  "opened-from-temporary": "reasonOpenedFromTemporary",
  manual: "reasonManual",
};

let currentTabId = null;

async function renderTabStatus() {
  const card = document.getElementById("status-card");
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab || !core.isWebUrl(tab.url)) {
    card.hidden = true;
    return;
  }
  currentTabId = tab.id;
  const status = await browser.runtime.sendMessage({ type: "get-tab-status", tabId: tab.id });

  const badge = document.getElementById("badge");
  badge.textContent = t(status.temporary ? "badgeTemporary" : "badgeNormal");
  badge.classList.toggle("temp", status.temporary);

  let text = t(status.temporary ? "statusTemporary" : "statusNormal");
  if (status.temporary && REASON_KEYS[status.reason]) text += " " + t(REASON_KEYS[status.reason]);
  document.getElementById("status-text").textContent = text;

  const toggle = document.getElementById("toggle");
  toggle.textContent = t(status.temporary ? "buttonKeep" : "buttonMakeTemporary");
  toggle.dataset.makeTemporary = String(!status.temporary);
  card.hidden = false;
}

document.getElementById("toggle").addEventListener("click", async (e) => {
  if (currentTabId === null) return;
  const temporary = e.currentTarget.dataset.makeTemporary === "true";
  await browser.runtime.sendMessage({ type: "set-temporary", tabId: currentTabId, temporary });
  await renderTabStatus();
});

renderTabStatus();

// ---------------------------------------------------------------- troubleshooting

function formatDebugLog(entries) {
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  return entries
    .map(({ t: time, event, ...rest }) => {
      const d = new Date(time);
      const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
      const body = Object.keys(rest).length ? " " + JSON.stringify(rest) : "";
      return `${clock} ${event}${body}`;
    })
    .join("\n");
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

document.getElementById("debug-copy").addEventListener("click", async () => {
  const { debugLog = [] } = await browser.storage.local.get("debugLog");
  const header = `Mayfly Tabs ${browser.runtime.getManifest().version} | ${navigator.userAgent}\n` +
    `settings: ${JSON.stringify({ ...settings, alwaysSites: settings.alwaysSites.length, neverSites: settings.neverSites.length })}\n`;
  await copyText(header + formatDebugLog(debugLog));
  document.getElementById("debug-status").textContent = t("debugCopied", String(debugLog.length));
});

document.getElementById("debug-clear").addEventListener("click", async () => {
  await browser.storage.local.set({ debugLog: [] });
  document.getElementById("debug-status").textContent = t("debugCleared");
});

load().then(render);
