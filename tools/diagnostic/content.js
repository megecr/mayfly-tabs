"use strict";

// Reports when a page is shown or hidden. When Firefox goes to the
// background, the visible page becomes "hidden": that is the signal we
// want to test for telling outside opens apart from in-app ones.

(function () {
  function referrerOrigin() {
    try {
      return document.referrer ? new URL(document.referrer).origin : "";
    } catch (_) {
      return "";
    }
  }

  function send(event, extra = {}) {
    browser.runtime
      .sendMessage({
        kind: "page",
        event,
        visibility: document.visibilityState,
        referrerOrigin: referrerOrigin(),
        ...extra,
      })
      .catch(() => {});
  }

  send("start");
  document.addEventListener("visibilitychange", () => send("visibility"));
  window.addEventListener("pageshow", (e) => send("pageshow", { persisted: e.persisted }));
})();
