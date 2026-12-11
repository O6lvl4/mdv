// What a document gets once it is on the page: colors for its code, math,
// figures, and the table of contents that follows the reading.

const loaded = new Map();
/// Loads a script of mdv's once, the first time something needs it.
const load = (src) => {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((done, fail) => {
      document.head.append(Object.assign(document.createElement("script"), { src, onload: done, onerror: () => fail(new Error(`${src} を読めません`)) }));
    }));
  }
  return loaded.get(src);
};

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

const colorCode = (main) => {
  for (const code of main.querySelectorAll("pre > code")) {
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
};

// ── Math ──

const drawMath = async (main) => {
  const formulas = main.querySelectorAll(".math");
  if (formulas.length === 0) return;
  if (!document.getElementById("katex")) {
    document.head.append(Object.assign(document.createElement("link"), { id: "katex", rel: "stylesheet", href: "vendor/katex.min.css" }));
  }
  await load("vendor/katex.min.js");
  for (const el of formulas) katex.render(el.textContent, el, { displayMode: "display" in el.dataset, throwOnError: false });
};

// ── Diagrams ──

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

// In the style sheet of a drawn figure a theme color becomes the variable it
// came from, so the figure follows the theme at once. Colors that Mermaid
// derives, and the ones a document gives (!important), stay until it is redrawn.
const followTheme = (svg, colors) => {
  const names = new Map(Object.entries(colors).map(([name, hex]) => [hex, name]).reverse());
  const swap = (css) => css.replace(/#[0-9a-f]{6}\b(?!\s*!important)/gi, (hex) => (names.has(hex.toLowerCase()) ? `var(--${names.get(hex.toLowerCase())})` : hex));
  return svg.replace(/<style>[\s\S]*?<\/style>/, swap);
};

// The diagrams on the page, and the drawings of the look they were drawn in: a
// document that is saved with the same diagram shows it without drawing again.
let diagrams = [];
let drawings = new Map();
let drawnLook = "";
const look = () => JSON.stringify([mdv.colorsOf(mdv.shown()), mdv.settings.font]);

// Mermaid first removes what has the id it is given, so each drawing has its
// own: the old figure stays until the new one is there.
let round = 0;
const drawDiagrams = async () => {
  const mine = diagrams;
  if (mine.length === 0) return;
  await load("vendor/mermaid.min.js");
  const c = mdv.colorsOf(mdv.shown());
  const font = `${mdv.family(mdv.settings.font)}, "Hiragino Sans", sans-serif`;
  // Mermaid measures the text, so the font has to be there first.
  await document.fonts.load(`15px ${font}`, "あa");
  if (look() !== drawnLook) drawings = new Map();
  drawnLook = look();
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
  for (const { el, source } of mine) {
    // Another document has taken the page.
    if (mine !== diagrams) return;
    round += 1;
    const id = `diagram-${round}`;
    try {
      const svg = drawings.get(source) ?? followTheme((await mermaid.render(id, source)).svg, c);
      // Two figures cannot share a drawing: its style sheet names its id.
      drawings.delete(source);
      el.innerHTML = svg;
      addSizeButton(el);
    } catch (error) {
      // The source stays readable, with the reason above it.
      document.getElementById(`d${id}`)?.remove();
      el.textContent = `図にできませんでした: ${error.message}\n\n${source}`;
    }
  }
  drawings = new Map(mine.filter(({ el }) => el.querySelector("svg")).map(({ el, source }) => [source, el.innerHTML]));
};

// One drawing at a time, and only for a look that is chosen and has settled.
let drawing = Promise.resolve();
const queueDiagrams = () => {
  drawing = drawing.then(drawDiagrams).catch((error) => mdv.say(error.message));
};
let settling;
document.addEventListener("mdv:theme", ({ detail }) => {
  clearTimeout(settling);
  if (detail.preview || diagrams.length === 0 || look() === drawnLook) return;
  settling = setTimeout(queueDiagrams, 300);
});

// ── The table of contents ──

let entries = new Map();
let headings = [];
const markSection = () => {
  const current = headings.findLast((h) => h.getBoundingClientRect().top < 80) ?? headings[0];
  for (const [id, a] of entries) a.classList.toggle("here", id === current?.id);
};
addEventListener("scroll", markSection, { passive: true });

const titleOf = (heading) => {
  const copy = heading.cloneNode(true);
  copy.querySelector(".anchor")?.remove();
  return copy.textContent.trim();
};

const fillContents = (main, toc) => {
  headings = [...main.querySelectorAll(":scope > h2[id], :scope > h3[id]")];
  if (headings.length < 2) headings = [];
  entries = new Map(headings.map((h) => [h.id, Object.assign(document.createElement("a"), { className: h.localName.replace("h", "l"), href: `#${encodeURIComponent(h.id)}`, textContent: titleOf(h) })]));
  toc.replaceChildren(...entries.values());
  toc.hidden = headings.length === 0;
  markSection();
};

/// Finishes the document that is now in `main`, and answers its title.
export const finish = (main, toc) => {
  colorCode(main);
  fillContents(main, toc);
  drawMath(main).catch((error) => mdv.say(error.message));
  diagrams = [...main.querySelectorAll("pre.mermaid")].map((el) => ({ el, source: el.textContent }));
  // What is already drawn appears with the text; the rest follows.
  if (look() === drawnLook) {
    for (const { el, source } of diagrams) if (drawings.has(source)) el.innerHTML = drawings.get(source);
  }
  queueDiagrams();
  const figures = main.querySelectorAll("pre[data-figure]");
  if (figures.length > 0) import("./figures.js").then(({ draw }) => { for (const pre of figures) draw(pre); }).catch((error) => mdv.say(error.message));
  const heading = main.querySelector("h1");
  return heading ? titleOf(heading) : "";
};
