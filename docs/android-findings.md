# How Firefox for Android reports tabs

Observed with the diagnostic add-on (`tools/diagnostic`) on Firefox Nightly 164,
Android 17. These notes drive how Mayfly Tabs detects throwaway tabs.

## Opening a page

| How it was opened | What the add-on sees |
| --- | --- |
| Normal home screen shortcut, Firefox in background | A tab is activated (often a pre-made spare tab, so no `tabs.onCreated` right before), loads `about:blank`, then the site URL directly. No `about:home` step. |
| "App" home screen shortcut (installed web app) | Tab is created but never activated in the main tab list. Firefox removes it itself about 2 s after you leave it. It does not pile up. |
| Search widget, Firefox in background | New tab is activated and loads `about:home`. About 2 s later the search URL loads. All navigations report `transitionType: "link"`. |
| `+` from a page, inside Firefox | Same as the widget, except the visible page fires `visibilitychange` → `hidden` at the same moment the new tab is activated. |
| `+` from the tab list, inside Firefox | Same as the widget. Opening the tab list hides the page about 1 s before the new tab is activated. |
| Firefox cold start from a shortcut | `runtime.onStartup` fires. The shortcut tab is already in `tabs.query()` and active. No `tabs.onCreated` for it. |
| Restored tab after restart | Appears with `tabs.onCreated` when selected; navigation has `transitionQualifiers: ["forward_back"]`. |

## Other facts

- Tab ids restart from 10001 on every Firefox start. They cannot be used to remember tabs across restarts.
- `openerTabId` is never set on the tabs above.
- Firefox keeps a spare blank tab ready, so `tabs.onCreated` timing says little; `tabs.onActivated` plus the first real navigation matters.
- Opening the add-on popup creates an `about:blank` tab that is never activated and hides the current page.
- After a restart the tab list showed 4 tabs but `tabs.query({})` returned 1 (the active one). Tabs restored in the tab list are invisible to add-ons until they are selected. Cleaning up "on next start" therefore cannot work; tabs must be closed before Firefox is closed.
- The background script keeps running after Firefox goes to the background: timers fired at 2, 10 and 30 s, not at 90 s. The event page was loaded again (`bg-load`) when Firefox came back.
- Opening the tab list hides the page, the same as going to the background. A user waited 10 s in the tab list before tapping `+`, so timing alone cannot tell the widget from an in-app new tab.
- Long-press a link → open in new tab: the tab is not activated, loads the URL directly, and the page reports the source site as referrer. No `openerTabId`, no `onCreatedNavigationTarget`.
- Opening history or bookmarks loads in the current tab, not a new one.

## Resulting rules

- **Shortcut (or other app):** a tab is activated and its first real navigation is an http(s) URL with no `about:home` step and no referrer, while no page was visible. Reliable.
- **Search widget:** looks like an in-app `+` tab. Only a heuristic (time since Firefox was last visible) can separate them.
- **Closing:** close a throwaway tab shortly after Firefox goes to the background (page hidden, nothing visible again), or when another tab is activated.
