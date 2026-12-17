# Mayfly Tabs: auto-close tabs from shortcuts and the search widget in Firefox for Android

**Mayfly Tabs** is a free, open source add-on for **Firefox on Android** that
automatically closes the tabs you open from **home screen shortcuts** and the
**Firefox search widget**, so they stop piling up in your tab list. Tabs you
open inside Firefox are never touched.

It works like the Google search bar on Android: search or open a site, read,
leave, and nothing is left behind.

![How Mayfly Tabs works: a tab opened from a home screen shortcut or the search widget becomes temporary and is closed about 10 seconds after you leave Firefox or switch tabs; a tab you open inside Firefox stays open](docs/images/how-it-works.svg)

> **Status:** early version (0.1). It works on Firefox Nightly for Android and
> is being tested before it goes on addons.mozilla.org. Feedback is welcome in
> [Issues](https://github.com/megecr/mayfly-tabs/issues).

## The problem

On Android, every time you open a news site from a home screen shortcut, or
search from the Firefox widget, Firefox opens a new tab and keeps it. After a
few days you have 30 or 40 tabs you never meant to keep, and you close them
one by one.

Firefox can close tabs after a day, a week or a month, but that is too slow,
and it closes every tab, including the ones you want. Private tabs or
Firefox Focus would forget your logins too.

Mayfly Tabs closes only the "throwaway" tabs, a few seconds after you leave
Firefox, and keeps everything else: your other tabs, your history, your logins.

## Features

- **Closes tabs from home screen shortcuts** when you leave Firefox or switch
  to another tab.
- **Closes searches from the Firefox search widget** (a best guess, see below).
- **Leaves your normal tabs alone.** Tabs opened with `+`, from links,
  bookmarks or history stay open.
- **Always / never lists:** always treat some sites as temporary, never close
  others.
- **Keep this tab:** one tap to keep a temporary tab you want to read later.
- **Works after a restart:** shortcuts that start a closed Firefox are caught
  too.
- **Private:** no data collection, no network requests, no account.
- English and Turkish.

## Install

- **Firefox Add-ons (addons.mozilla.org):** coming soon.
- **Signed `.xpi` on [Releases](https://github.com/megecr/mayfly-tabs/releases):**
  coming with the addons.mozilla.org release.
- **Try it now on Firefox Nightly for Android:** build the `.xpi`
  (`npm run build`), then in
  Nightly set `xpinstall.signatures.required` to `false` in `about:config`,
  enable the debug menu (Settings → About Firefox Nightly → tap the logo 5
  times) and use **Install extension from file**.

## How to use

Install it and keep using Firefox as before. To check or change things, open
**⋮ → Extensions → Mayfly Tabs**.

<p align="center">
  <img src="docs/images/settings.png" width="300" alt="Mayfly Tabs settings: the current tab is marked Temporary with a Keep this tab button, switches for home screen shortcuts and the search widget, and lists of always and never temporary sites">
</p>

| Setting | What it does |
| --- | --- |
| **Home screen shortcuts** (on) | Pages opened from a home screen shortcut become temporary. Links opened from other apps look the same to Firefox, so they count too. |
| **Search widget** (on) | A search in a new tab right after Firefox was in the background becomes temporary. This is a best guess: a tab opened inside Firefox can be caught by mistake; tap **Keep this tab**. |
| **Always temporary** | New tabs on these sites are always temporary. |
| **Never temporary** | These sites are never closed. |

Temporary tabs close about **10 seconds after you leave Firefox**, or right
away when you switch to another tab. If you come back within 10 seconds, the
tab is still there. Links you open in a new tab from a temporary tab are
temporary too.

**Tip:** for searches that are always caught, add a home screen shortcut to
your search engine (for example google.com) and use it instead of the widget.
Shortcuts are detected reliably; the widget is not.

## FAQ

**Does it delete my history or logins?**
No. It only closes tabs. History, cookies and logins stay as they are.

**Is it the same as private browsing or Firefox Focus?**
No. Those forget everything, including logins. Mayfly Tabs only closes the
tab and keeps the rest.

**Does it work on desktop Firefox?**
It is made for Firefox on Android. The rules are based on how Firefox for
Android reports tabs, so on desktop it may not behave as described.

**Why does it ask for access to all websites?**
To notice when a page is shown or hidden, which is how it knows Firefox went
to the background. The script it adds to pages sends only "visible" or
"hidden"; it reads nothing from the page.

**What about sites added as an app?**
Sites added with "Install" (as an app) instead of "Add to Home screen"
already close themselves in Firefox and don't need Mayfly Tabs.

**Something doesn't work. How do I report it?**
Open **⋮ → Extensions → Mayfly Tabs → Troubleshooting → Copy log** and paste
it into a [new issue](https://github.com/megecr/mayfly-tabs/issues/new). The
log contains only site names, not full addresses.

## Known limits

- The search widget looks almost the same to Firefox as a new tab opened
  inside Firefox, so widget detection is a guess based on timing.
- If Firefox is closed while you are reading a site in a normal tab, and you
  later open the same site from its shortcut, Mayfly can't tell the shortcut
  from Firefox restoring your tab, so that tab stays normal.

## Privacy

Mayfly Tabs collects no data, sends nothing anywhere and makes no network
requests. Settings and the troubleshooting log stay on your device.

## How it works

Firefox doesn't tell add-ons where a tab came from, so Mayfly Tabs reads the
signs: a new tab that goes straight to a web page while Firefox was not on
screen came from a shortcut; a new tab that starts on the home page and
searches right after Firefox was away came from the widget. The measurements
behind these rules are in [docs/android-findings.md](docs/android-findings.md).

## Development

```
extension/          the add-on
  core.js           decision rules (no browser APIs, unit tested)
  background.js     tab tracking and closing
tests/              unit tests for core.js
tools/diagnostic/   test add-on that logs what Firefox reports
tools/pack.py       packages a folder as .xpi
```

```sh
npm test        # unit tests (Node 20+)
npm run lint    # Mozilla's add-on linter
npm run build   # dist/mayfly-tabs.xpi
```

Contributions and translations are welcome. Add a language under
`extension/_locales/`.

## License

[MIT](LICENSE)
