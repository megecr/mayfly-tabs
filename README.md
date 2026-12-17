# Mayfly Tabs

Throwaway tabs for Firefox on Android.

Open a site from a home screen shortcut or search from the Firefox widget,
read what you need, leave. Mayfly Tabs closes those tabs for you, so they
don't pile up in your tab list. Tabs you open inside Firefox are never touched.

> Status: early development. The add-on itself is not ready yet.

## Privacy

Mayfly Tabs does not collect or send any data. It makes no network requests.
Your settings are stored only in your browser.

## Development

The main add-on is being built. For now this repository contains a
diagnostic tool:

- `tools/diagnostic/`: a test add-on that records how Firefox reports new
  tabs (shortcut, widget, in-app), so Mayfly Tabs can tell them apart.
  Search terms are masked in the log.

Package it as an `.xpi`:

```sh
python tools/pack.py tools/diagnostic dist/mayfly-diagnostic.xpi
```

Install it on Firefox Nightly for Android: set
`xpinstall.signatures.required` to `false` in `about:config`, enable the
debug menu (Settings → About → tap the logo 5 times), then use
**Install extension from file**.

## License

[MIT](LICENSE)
