# Mayfly Tabs

Throwaway tabs for Firefox on Android.

Open a site from a home screen shortcut or search from the Firefox widget,
read what you need, leave. Mayfly Tabs closes those tabs for you, so they
don't pile up in your tab list. Tabs you open inside Firefox are left alone.

```mermaid
flowchart LR
    A[Home screen shortcut<br>or search widget] --> B[Temporary tab]
    B -- you leave Firefox --> C[Closed after ~10 s]
    B -- you switch tabs --> C
    D[Tab you open<br>inside Firefox] --> E[Stays open]
```

> Status: early version (0.1). Tested logic, not yet widely used. Feedback welcome in Issues.

## What counts as temporary

| Setting | What it does |
| --- | --- |
| **Home screen shortcuts** (on) | Pages opened from a home screen shortcut. Links opened from other apps look the same to Firefox, so they count too. |
| **Search widget** (on) | A best guess: a search in a new tab right after Firefox was in the background. A tab opened inside Firefox can be caught by mistake; tap **Keep this tab**. |
| **Always temporary** sites | New tabs on these sites are always temporary. |
| **Never temporary** sites | Never closed. |

Temporary tabs close about 10 seconds after you leave Firefox, or right
away when you switch to another tab. Links you open in a new tab from a
temporary tab are temporary too.

Open Mayfly Tabs from the menu (⋮ → Extensions → Mayfly Tabs) to get the
settings. The top of the page shows whether the current tab is temporary,
with a button to keep it or to make it temporary.

<p align="center">
  <img src="docs/images/settings.png" width="300" alt="Mayfly Tabs settings: the current tab is marked Temporary with a Keep this tab button, switches for home screen shortcuts and the search widget, and lists of always and never temporary sites">
</p>

**Known limit:** if Firefox is closed while you are reading a site in a
normal tab, and you later open the same site from its shortcut, Mayfly
cannot tell the shortcut from Firefox restoring your tab, so that tab stays
normal.

**Tip:** for searches that are always caught, add a home screen shortcut to
your search engine (for example google.com) and use it instead of the
widget. Shortcuts are detected reliably; the widget is not.

Sites added as an **app** ("Install" instead of "Add to Home screen") already
close themselves in Firefox and don't need Mayfly Tabs.

## Privacy

Mayfly Tabs does not collect or send any data and makes no network
requests. Settings stay in your browser.

It asks for access to all sites only to notice when a page is shown or
hidden (that is how it knows Firefox went to the background). The script
it adds to pages reads nothing from them.

## How it works

Firefox does not tell add-ons where a tab came from, so Mayfly Tabs
reads the signs: a new tab that goes straight to a web page while Firefox
was not on screen came from a shortcut; a new tab that starts on the home
page and searches right after Firefox was away came from the widget.
The measurements behind these rules are in
[docs/android-findings.md](docs/android-findings.md).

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

To try an unsigned build on Firefox Nightly for Android: set
`xpinstall.signatures.required` to `false` in `about:config`, enable the
debug menu (Settings → About → tap the logo 5 times), then use
**Install extension from file**.

## License

[MIT](LICENSE)
