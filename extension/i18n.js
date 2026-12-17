"use strict";

// Fills elements marked with data-i18n (text) or data-i18n-placeholder
// from _locales/<language>/messages.json.

function t(key, subs) {
  return browser.i18n.getMessage(key, subs) || key;
}

function applyI18n(root = document) {
  document.documentElement.lang = browser.i18n.getUILanguage();
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
}

applyI18n();
