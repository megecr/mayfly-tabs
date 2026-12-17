"use strict";

const logEl = document.getElementById("log");
const statusEl = document.getElementById("status");

function pad(n, w = 2) {
  return String(n).padStart(w, "0");
}

function fmtTime(t) {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

function formatEntries(entries) {
  return entries
    .map((e) => {
      const { t, type, ...rest } = e;
      const body = Object.keys(rest).length ? " " + JSON.stringify(rest) : "";
      return `${fmtTime(t)} ${type}${body}`;
    })
    .join("\n");
}

async function render() {
  const { log = [] } = await browser.storage.local.get("log");
  logEl.textContent = formatEntries(log) || "(log boş)";
  return log;
}

function setStatus(text) {
  statusEl.textContent = text;
}

async function addNote(text) {
  text = text.trim();
  if (!text) return;
  await browser.runtime.sendMessage({ kind: "note", text });
  setStatus("Not eklendi: " + text);
  await render();
}

async function copyLog() {
  const log = await render();
  const header = `Mayfly Diagnostic 0.0.3 | ${navigator.userAgent}\n`;
  const text = header + formatEntries(log);
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {
    // Fallback for contexts where the async clipboard API is refused.
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  setStatus(`Kopyalandı (${log.length} satır).`);
}

for (const btn of document.querySelectorAll("button[data-note]")) {
  btn.addEventListener("click", () => addNote(btn.dataset.note));
}

document.getElementById("snapshot").addEventListener("click", async () => {
  await browser.runtime.sendMessage({ kind: "snapshot" });
  setStatus("Açık sekmeler loga yazıldı.");
  await render();
});

document.getElementById("add-note").addEventListener("click", () => {
  const input = document.getElementById("note");
  addNote(input.value).then(() => (input.value = ""));
});

document.getElementById("copy").addEventListener("click", copyLog);
document.getElementById("refresh").addEventListener("click", render);
document.getElementById("clear").addEventListener("click", async () => {
  await browser.storage.local.set({ log: [] });
  setStatus("Log temizlendi.");
  await render();
});

render();
