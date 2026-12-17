"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../extension/core.js");

const SETTINGS = { shortcuts: true, widget: true, alwaysSites: [], neverSites: [] };
const SEARCH = "https://www.google.com/search?client=firefox-b-m&q=x";

function nav(url, qualifiers = []) {
  return { url, qualifiers };
}

test("normalizeSite accepts common input", () => {
  assert.equal(core.normalizeSite("BBC.com"), "bbc.com");
  assert.equal(core.normalizeSite("  https://www.bbc.com/news?x=1 "), "bbc.com");
  assert.equal(core.normalizeSite("news.bbc.co.uk"), "news.bbc.co.uk");
});

test("normalizeSite rejects things that are not sites", () => {
  for (const bad of ["", "   ", "hello", "javascript:alert(1)", "file:///etc", "a b.com", null]) {
    assert.equal(core.normalizeSite(bad), null, String(bad));
  }
});

test("siteInList matches subdomains but not look-alikes", () => {
  const list = ["bbc.com"];
  assert.ok(core.siteInList("https://www.bbc.com/", list));
  assert.ok(core.siteInList("https://news.bbc.com/a", list));
  assert.ok(!core.siteInList("https://notbbc.com/", list));
  assert.ok(!core.siteInList("https://bbc.com.evil.io/", list));
  assert.ok(!core.siteInList("about:home", list));
});

test("awayMsAt: no reports means Firefox just started", () => {
  assert.equal(core.awayMsAt([], 1000), Infinity);
});

test("awayMsAt: a visible page means not away", () => {
  const events = [{ t: 100, visible: true }];
  assert.equal(core.awayMsAt(events, 5000), 0);
});

test("awayMsAt: time since the last page was hidden, ignoring later reports", () => {
  const events = [
    { t: 100, visible: true },
    { t: 1000, visible: false },
    { t: 9000, visible: true },
  ];
  assert.equal(core.awayMsAt(events, 4000), 3000);
});

test("normal shortcut while Firefox was in the background is temporary", () => {
  const c = { awayMs: 9000, sawHome: false };
  assert.equal(core.classifyNavigation(c, nav("about:blank"), SETTINGS).decision, "wait");
  const r = core.classifyNavigation(c, nav("https://www.economist.com/"), SETTINGS);
  assert.deepEqual(r, { decision: "temporary", reason: "shortcut" });
});

test("direct page in a new tab while a page was visible stays normal", () => {
  const c = { awayMs: 0, sawHome: false };
  const r = core.classifyNavigation(c, nav("https://example.com/"), SETTINGS);
  assert.equal(r.decision, "normal");
});

test("shortcut detection can be turned off", () => {
  const c = { awayMs: 9000, sawHome: false };
  const r = core.classifyNavigation(c, nav("https://example.com/"), { ...SETTINGS, shortcuts: false });
  assert.equal(r.decision, "normal");
});

test("home page step is remembered", () => {
  const c = { awayMs: 0, sawHome: false };
  assert.deepEqual(core.classifyNavigation(c, nav("about:home"), SETTINGS), { decision: "wait", sawHome: true });
});

test("search from a new tab after a long time away counts as the widget", () => {
  const c = { awayMs: 60000, sawHome: true };
  assert.deepEqual(core.classifyNavigation(c, nav(SEARCH), SETTINGS), { decision: "temporary", reason: "widget" });
});

test("search from + inside Firefox stays normal, even after waiting in the tab list", () => {
  for (const awayMs of [0, 1000, 10000]) {
    const r = core.classifyNavigation({ awayMs, sawHome: true }, nav(SEARCH), SETTINGS);
    assert.equal(r.decision, "normal", `awayMs=${awayMs}`);
  }
});

test("widget detection can be turned off", () => {
  const r = core.classifyNavigation({ awayMs: 60000, sawHome: true }, nav(SEARCH), { ...SETTINGS, widget: false });
  assert.equal(r.decision, "normal");
});

test("cold start (never seen a page) counts as away", () => {
  const r = core.classifyNavigation({ awayMs: Infinity, sawHome: true }, nav(SEARCH), SETTINGS);
  assert.equal(r.decision, "temporary");
});

test("restored tabs are never new throwaway tabs", () => {
  const r = core.classifyNavigation({ awayMs: Infinity, sawHome: false }, nav(SEARCH, ["forward_back"]), SETTINGS);
  assert.deepEqual(r, { decision: "normal", reason: "restored" });
});

test("always-temporary sites win even inside Firefox", () => {
  const s = { ...SETTINGS, alwaysSites: ["bbc.com"] };
  const r = core.classifyNavigation({ awayMs: 0, sawHome: true }, nav("https://www.bbc.com/news"), s);
  assert.deepEqual(r, { decision: "temporary", reason: "always-site" });
});

test("never-temporary sites win over everything", () => {
  const s = { ...SETTINGS, alwaysSites: ["github.com"], neverSites: ["github.com"] };
  const r = core.classifyNavigation({ awayMs: 9000, sawHome: false }, nav("https://github.com/"), s);
  assert.deepEqual(r, { decision: "normal", reason: "never-site" });
});

test("non-web pages are left alone", () => {
  const r = core.classifyNavigation({ awayMs: 9000, sawHome: false }, nav("moz-extension://x/options.html"), SETTINGS);
  assert.equal(r.decision, "normal");
});

test("sameUrl ignores the fragment only", () => {
  assert.ok(core.sameUrl("https://a.com/x#1", "https://a.com/x#2"));
  assert.ok(!core.sameUrl("https://a.com/x?a=1", "https://a.com/x?a=2"));
  assert.ok(!core.sameUrl(undefined, "https://a.com/"));
});

test("startup: a page other than the last shown one was opened from outside", () => {
  const eco = "https://www.economist.com/x";
  // The last shown page was Mayfly's settings page, not a web page.
  assert.ok(core.openedFromOutsideAtStartup(eco, "moz-extension://abc/options.html"));
  assert.ok(core.openedFromOutsideAtStartup(eco, "about:home"));
  assert.ok(core.openedFromOutsideAtStartup(eco, undefined));
  assert.ok(!core.openedFromOutsideAtStartup(eco, eco + "#top"));
  assert.ok(!core.openedFromOutsideAtStartup("about:home", "https://a.com/"));
});

test("shouldRememberAsLastShown skips the blank page of a new tab", () => {
  assert.ok(core.shouldRememberAsLastShown("https://a.com/"));
  assert.ok(core.shouldRememberAsLastShown("about:home"));
  assert.ok(core.shouldRememberAsLastShown("moz-extension://abc/options.html"));
  assert.ok(!core.shouldRememberAsLastShown("about:blank"));
  assert.ok(!core.shouldRememberAsLastShown(""));
  assert.ok(!core.shouldRememberAsLastShown(undefined));
});

test("mergeLeftovers dedupes, drops old entries and caps the list", () => {
  const now = 10_000_000_000;
  const old = { url: "https://old.com/", t: now - 8 * 24 * 3600 * 1000 };
  const keep = { url: "https://keep.com/", t: now - 1000 };
  const merged = core.mergeLeftovers([old, keep], ["https://keep.com/#x", "https://new.com/", "about:home"], now);
  assert.deepEqual(merged.map((e) => e.url), ["https://keep.com/", "https://new.com/"]);

  const many = Array.from({ length: 60 }, (_, i) => `https://s${i}.com/`);
  assert.equal(core.mergeLeftovers([], many, now).length, 50);
});
