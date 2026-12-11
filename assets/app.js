// The page's own behavior: code colors, math, figures, the current section, reload on save.
"use strict";

const load = (src) => new Promise((resolve, reject) => {
  document.head.append(Object.assign(document.createElement("script"), { src, onload: resolve, onerror: reject }));
});

const button = (text, onclick) => Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick });

// ── Code ──

hljs.registerAliases(["jsonc", "json5", "ndjson"], { languageName: "json" });
hljs.registerLanguage("hcl", (h) => ({
  aliases: ["terraform", "tf", "tfvars"],
  keywords: {
    keyword: "resource data module variable output locals provider terraform backend moved import check removed for in if",
    literal: "true false null",
    built_in: "var local each count self path",
  },
  contains: [
    h.HASH_COMMENT_MODE, h.C_LINE_COMMENT_MODE, h.C_BLOCK_COMMENT_MODE, h.NUMBER_MODE,
    { scope: "string", begin: '"', end: '"', contains: [h.BACKSLASH_ESCAPE, { scope: "subst", begin: /\$\{/, end: /\}/ }] },
    { scope: "string", begin: /<<-?\s*(\w+)/, end: /^\s*\w+$/ },
    { scope: "attr", begin: /^\s*[\w-]+(?=\s*=[^=])/ },
  ],
}));
hljs.registerLanguage("almide", (h) => ({
  aliases: ["almd"],
  keywords: {
    keyword: "fn effect let var mut type protocol match if then else for in while guard import test local mod and or not fan break continue",
    literal: "true false none",
    built_in: "some ok err println eprintln panic assert assert_eq assert_ne",
  },
  contains: [
    h.C_LINE_COMMENT_MODE, h.C_NUMBER_MODE,
    { scope: "string", begin: 'r?"""', end: '"""' },
    { scope: "string", begin: '"', end: '"', contains: [h.BACKSLASH_ESCAPE, { scope: "subst", begin: /\$\{/, end: /\}/ }] },
    { scope: "type", begin: /\b[A-Z]\w*/ },
    { scope: "title.function", begin: /(?<=\bfn )[\w.]+/ },
  ],
}));

for (const code of document.querySelectorAll("main pre > code")) {
  const language = /language-(\S+)/.exec(code.className)?.[1];
  // A language hljs does not know stays plain instead of being guessed.
  if (language && hljs.getLanguage(language)) hljs.highlightElement(code);
  const box = Object.assign(document.createElement("div"), { className: "code" });
  const copy = button("コピー", async () => {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = "コピーしました";
    setTimeout(() => { copy.textContent = "コピー"; }, 1500);
  });
  code.parentElement.replaceWith(box);
  box.append(code.parentElement, copy);
}

// ── Math ──

const formulas = document.querySelectorAll(".math");
if (formulas.length > 0) {
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/.mdv/katex.css" }));
  load("/.mdv/katex.js").then(() => {
    for (const el of formulas) katex.render(el.textContent, el, { displayMode: "display" in el.dataset, throwOnError: false });
  });
}

// ── Figures ──

// A figure wider than the page is shrunk to fit; the button shows it at full size.
const addSizeButton = (el) => {
  const figure = el.parentElement;
  const svg = el.querySelector("svg");
  const natural = svg.viewBox.baseVal.width;
  figure.querySelector(":scope > button")?.remove();
  // A few percent smaller reads as well as full size.
  if (natural <= el.clientWidth * 1.1) return;
  const show = (full) => {
    svg.style.maxWidth = full ? "none" : `${natural}px`;
    svg.style.width = full ? `${natural}px` : "100%";
    toggle.textContent = full ? "幅に合わせる" : "原寸で見る";
    toggle.ariaPressed = String(full);
  };
  const toggle = button("", () => show(toggle.ariaPressed !== "true"));
  show(false);
  figure.prepend(toggle);
};

const diagrams = [...document.querySelectorAll("pre.mermaid")].map((el) => ({ el, source: el.textContent }));

// In the style sheet of a drawn figure a theme color becomes the variable it
// came from, so the figure follows the theme at once. Colors that Mermaid
// derives, and the ones a document gives (!important), stay until it is redrawn.
const followTheme = (svg, colors) => {
  const names = new Map(Object.entries(colors).map(([name, hex]) => [hex, name]).reverse());
  const swap = (css) => css.replace(/#[0-9a-f]{6}\b(?!\s*!important)/gi, (hex) => (names.has(hex.toLowerCase()) ? `var(--${names.get(hex.toLowerCase())})` : hex));
  return svg.replace(/<style>[\s\S]*?<\/style>/, swap);
};

// Mermaid first removes what has the id it is given, so each drawing has its
// own: the old figure stays until the new one is there.
let round = 0;
const drawDiagrams = async () => {
  round += 1;
  const c = mdv.colorsOf(mdv.shown());
  const font = `${mdv.family(mdv.settings.font)}, "Hiragino Sans", sans-serif`;
  // Mermaid measures the text, so the font has to be there first.
  await document.fonts.load(`15px ${font}`, "あa");
  mermaid.initialize({
    startOnLoad: false, securityLevel: "strict", theme: "base", look: "classic",
    themeVariables: {
      darkMode: mdv.shown().scheme === "dark", background: c.bg, fontSize: "15px", fontFamily: font,
      primaryColor: c.faint, primaryTextColor: c.ink, primaryBorderColor: c.soft,
      secondaryColor: c.faint, tertiaryColor: c.bg, tertiaryBorderColor: c.line,
      lineColor: c.soft, textColor: c.ink, edgeLabelBackground: c.bg,
      clusterBkg: c.bg, clusterBorder: c.line, noteBkgColor: c.faint, noteTextColor: c.ink, noteBorderColor: c.line,
    },
  });
  for (const [i, { el, source }] of diagrams.entries()) {
    const id = `diagram-${round}-${i}`;
    try {
      const { svg } = await mermaid.render(id, source);
      el.innerHTML = followTheme(svg, c);
      addSizeButton(el);
    } catch (error) {
      // The source stays readable, with the reason above it.
      document.getElementById(`d${id}`)?.remove();
      el.textContent = `図にできませんでした: ${error.message}\n\n${source}`;
    }
  }
};

if (diagrams.length > 0) {
  load("/.mdv/mermaid.js").then(() => {
    // One drawing at a time, and only for a look that is chosen and has settled.
    const look = () => JSON.stringify([mdv.colorsOf(mdv.shown()), mdv.settings.font]);
    let drawing = drawDiagrams();
    let drawn = look();
    let settling;
    document.addEventListener("mdv:theme", ({ detail }) => {
      clearTimeout(settling);
      if (detail.preview || look() === drawn) return;
      settling = setTimeout(() => {
        drawn = look();
        drawing = drawing.then(drawDiagrams);
      }, 300);
    });
  });
}

if (document.querySelector("pre[data-figure]")) load("/.mdv/figures.js");

// ── The section being read ──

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

// ── Reload on save ──

const STOPPED = "mdv が止まっています（保存しても更新されません）";
const watch = async () => {
  const note = document.getElementById("state");
  try {
    const response = await fetch("/.mdv/version", { headers: { "X-Mdv-Path": location.pathname }, cache: "no-store" });
    const now = await response.text();
    if (note.textContent === STOPPED) note.textContent = "";
    // An empty version is a file being replaced: wait for the new one.
    if (response.ok && now !== "" && now !== document.body.dataset.version) return location.reload();
  } catch {
    note.textContent = STOPPED;
  }
  setTimeout(watch, document.hidden ? 5000 : 700);
};
if (document.body.dataset.version !== "") watch();
