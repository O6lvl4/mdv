// The page's own behavior: code colors, diagrams, the current section, reload on save.
"use strict";

const dark = matchMedia("(prefers-color-scheme: dark)");

for (const code of document.querySelectorAll("pre > code[class^='language-']")) {
  // An unknown language stays plain instead of being guessed.
  if (window.hljs?.getLanguage(code.className.slice("language-".length))) hljs.highlightElement(code);
}

const diagrams = [...document.querySelectorAll("pre.mermaid")].map((el) => ({ el, source: el.textContent }));

// A diagram wider than the page is shrunk to fit; the button shows it at full size.
const addSizeButton = (el) => {
  const figure = el.parentElement;
  const svg = el.querySelector("svg");
  const natural = svg.viewBox.baseVal.width;
  figure.querySelector("button")?.remove();
  if (natural <= el.clientWidth) return;
  const button = document.createElement("button");
  const show = (full) => {
    svg.style.maxWidth = full ? "none" : `${natural}px`;
    svg.style.width = full ? `${natural}px` : "100%";
    button.textContent = full ? "幅に合わせる" : "原寸で見る";
    button.ariaPressed = String(full);
  };
  button.onclick = () => show(button.ariaPressed !== "true");
  show(false);
  figure.prepend(button);
};

const drawDiagrams = async () => {
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark.matches ? "dark" : "default" });
  for (const [i, { el, source }] of diagrams.entries()) {
    try {
      const { svg } = await mermaid.render(`diagram-${i}`, source);
      el.innerHTML = svg;
      addSizeButton(el);
    } catch (error) {
      // The source stays readable, with the reason above it.
      document.getElementById(`ddiagram-${i}`)?.remove();
      el.textContent = `図にできませんでした: ${error.message}\n\n${source}`;
    }
  }
};

if (diagrams.length > 0) {
  const script = document.createElement("script");
  script.src = "/.mdv/mermaid.js";
  script.onload = drawDiagrams;
  document.head.append(script);
  dark.addEventListener("change", drawDiagrams);
}

const entries = new Map([...document.querySelectorAll(".toc a")].map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
const headings = [...entries.keys()].map((id) => document.getElementById(id)).filter(Boolean);
const markSection = () => {
  const current = headings.findLast((h) => h.getBoundingClientRect().top < 80) ?? headings[0];
  for (const [id, a] of entries) a.classList.toggle("here", id === current?.id);
};
if (headings.length > 0) {
  addEventListener("scroll", markSection, { passive: true });
  markSection();
}

const state = document.getElementById("state");
const watch = async () => {
  try {
    const response = await fetch("/.mdv/version", { headers: { "X-Mdv-Path": location.pathname }, cache: "no-store" });
    const now = await response.text();
    state.textContent = "";
    // An empty version is a file being replaced: wait for the new one.
    if (response.ok && now !== "" && now !== document.body.dataset.version) return location.reload();
  } catch {
    state.textContent = "mdv が止まっています（保存しても更新されません）";
  }
  setTimeout(watch, document.hidden ? 5000 : 700);
};
if (document.body.dataset.version !== "") watch();
