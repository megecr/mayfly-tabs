"use strict";

// Tells Mayfly Tabs when this page is shown or hidden. A hidden page with
// nothing shown after it means Firefox went to the background. This script
// reads nothing from the page: it only sends "visible" or "hidden" and the
// time. It is also used by Mayfly's own pages (popup and settings).

(function () {
  function report() {
    browser.runtime
      .sendMessage({ type: "visibility", visible: document.visibilityState === "visible", t: Date.now() })
      .catch(() => {});
  }

  report();
  document.addEventListener("visibilitychange", report);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) report();
  });
})();
