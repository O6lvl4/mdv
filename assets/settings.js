// The reader's settings: applied before the page is drawn, changed from the gear.
// The server keeps them as it gets them; what they mean is only known here.
"use strict";

const THEMES = [
  ["auto", "自動"], ["light", "ライト"], ["sepia", "セピア"], ["green", "若葉"],
  ["dark", "ダーク"], ["nord", "ノルド"], ["plum", "プラム"], ["black", "ブラック"],
];
const DARK_THEMES = ["dark", "nord", "plum", "black"];
const FONTS = [
  ["", "標準（ヒラギノ角ゴ）"], ["Hiragino Maru Gothic ProN", "ヒラギノ丸ゴ"], ["Hiragino Mincho ProN", "ヒラギノ明朝"],
  ["YuGothic", "游ゴシック"], ["YuMincho", "游明朝"], ["BIZ UDPGothic", "BIZ UDPゴシック"], ["Klee", "クレー"],
];
const CODE_FONTS = [["", "標準（SF Mono）"], ["Menlo", "Menlo"], ["Monaco", "Monaco"], ["Osaka-Mono", "Osaka 等幅"], ["BIZ UDGothic", "BIZ UDゴシック"]];
const WIDTH_MAX = 1800;
const RANGES = {
  size: { label: "文字の大きさ", min: 12, max: 26, step: 1, show: (v) => `${v}px` },
  leading: { label: "行の高さ", min: 1.2, max: 2.4, step: 0.05, show: (v) => v.toFixed(2) },
  spacing: { label: "文字の間隔", min: 0, max: 0.15, step: 0.01, show: (v) => v.toFixed(2) },
  width: { label: "本文の幅", min: 600, max: WIDTH_MAX, step: 20, show: (v) => (v >= WIDTH_MAX ? "最大" : `${v}px`) },
};
const CHECKS = { stripes: "表の行を縞模様にする", wrap: "コードの長い行を折り返す" };
const TOC = [["left", "左に出す"], ["right", "右に出す"], ["none", "出さない"]];
const DEFAULTS = {
  theme: "auto", font: "", codeFont: "", size: 16, leading: 1.75, spacing: 0, width: 980, toc: "left", stripes: false, wrap: false, css: "",
};

const root = document.documentElement;
const systemDark = matchMedia("(prefers-color-scheme: dark)");

// A value of another type, from an older version or an edit by hand, is the default.
const read = (text) => {
  let saved = {};
  try {
    saved = JSON.parse(text);
  } catch {
    // An unreadable file is no settings.
  }
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, typeof saved?.[k] === typeof d ? saved[k] : d]));
};

let settings = read(root.dataset.settings);

const family = (name, fallback) => (name === "" ? "" : `"${name.replace(/["\\]/g, "")}", ${fallback}`);

const userStyle = document.createElement("style");
document.head.append(userStyle);

const apply = () => {
  const theme = settings.theme === "auto" ? (systemDark.matches ? "dark" : "light") : settings.theme;
  const scheme = DARK_THEMES.includes(theme) ? "dark" : "light";
  Object.assign(root.dataset, { theme, scheme, toc: settings.toc, stripes: settings.stripes, wrap: settings.wrap });
  // An empty value gives the property back to the style sheet.
  const set = (name, value) => root.style.setProperty(name, value);
  set("--font", family(settings.font, "-apple-system, \"Hiragino Sans\", sans-serif"));
  set("--code-font", family(settings.codeFont, "ui-monospace, Menlo, monospace"));
  set("--size", `${settings.size}px`);
  set("--leading", settings.leading);
  set("--spacing", `${settings.spacing}em`);
  set("--width", settings.width >= WIDTH_MAX ? "none" : `${settings.width}px`);
  userStyle.textContent = settings.css;
  document.getElementById("hl-light").media = scheme === "light" ? "all" : "not all";
  document.getElementById("hl-dark").media = scheme === "dark" ? "all" : "not all";
  // <picture> follows the chosen theme, not only the system.
  for (const source of document.querySelectorAll("picture source")) {
    source.dataset.media ??= source.media;
    const asked = /prefers-color-scheme:\s*(dark|light)/.exec(source.dataset.media)?.[1];
    if (asked) source.media = asked === scheme ? "all" : "not all";
  }
  document.dispatchEvent(new Event("mdv:theme"));
};

const state = (text) => {
  document.getElementById("state").textContent = text;
};

let waiting;
const save = () => {
  clearTimeout(waiting);
  waiting = setTimeout(async () => {
    try {
      const response = await fetch("/.mdv/settings", { method: "POST", headers: { "X-Mdv": "settings" }, body: JSON.stringify(settings, null, 2) });
      state(response.ok ? "" : "設定を保存できませんでした");
    } catch {
      state("設定を保存できませんでした（mdv が止まっています）");
    }
  }, 300);
};

const change = (key, value) => {
  settings = { ...settings, [key]: value };
  apply();
  save();
};

const el = (tag, props = {}, ...children) => {
  const { data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  node.append(...children);
  return node;
};

// Every font of this Mac, once the browser is allowed to say. Chrome only.
const localFonts = async (onlyMono) => {
  const families = [...new Set((await queryLocalFonts()).map((f) => f.family))];
  if (!onlyMono) return families;
  const pen = document.createElement("canvas").getContext("2d");
  return families.filter((name) => {
    pen.font = `20px "${name}", serif`;
    return Math.abs(pen.measureText("iiii").width - pen.measureText("MMMM").width) < 0.1;
  });
};

const fontSelect = (key, label, presets) => {
  const select = el("select");
  const fill = (names) => {
    const known = [...presets, ...names.map((n) => [n, n])];
    const listed = known.some(([v]) => v === settings[key]) ? known : [...known, [settings[key], settings[key]]];
    select.replaceChildren(...listed.map(([value, text]) => el("option", { value, textContent: text })));
    if ("queryLocalFonts" in window && names.length === 0) select.append(el("option", { value: "?", textContent: "この Mac のフォントから選ぶ…" }));
    select.value = settings[key];
  };
  fill([]);
  select.onchange = async () => {
    if (select.value !== "?") return change(key, select.value);
    select.value = settings[key];
    try {
      const names = await localFonts(key === "codeFont");
      if (names.length === 0) throw new Error("none");
      fill(names);
      state("フォントの一覧を読みました。もう一度開いて選んでください");
      setTimeout(() => state(""), 5000);
    } catch {
      state("ブラウザがフォントの一覧を許可していません");
    }
  };
  return el("label", {}, label, select);
};

const range = (key) => {
  const { label, min, max, step, show } = RANGES[key];
  const output = el("output", { textContent: show(settings[key]) });
  const input = el("input", { type: "range", min, max, step, value: settings[key] });
  input.oninput = () => {
    output.textContent = show(input.valueAsNumber);
    change(key, input.valueAsNumber);
  };
  return el("label", {}, label, input, output);
};

const check = (key) => {
  const input = el("input", { type: "checkbox", checked: settings[key], onchange: () => change(key, input.checked) });
  return el("label", { className: "check" }, input, CHECKS[key]);
};

const themeTiles = () => {
  const tiles = THEMES.map(([value, text]) => {
    const shown = value === "auto" ? (systemDark.matches ? "dark" : "light") : value;
    const tile = el("button", { type: "button", textContent: text, ariaPressed: String(settings.theme === value), data: { theme: shown } });
    tile.onclick = () => {
      change("theme", value);
      for (const other of tiles) other.ariaPressed = String(other === tile);
    };
    return tile;
  });
  return el("div", { className: "themes" }, ...tiles);
};

const tocSelect = () => {
  const select = el("select", {}, ...TOC.map(([value, textContent]) => el("option", { value, textContent })));
  select.value = settings.toc;
  select.onchange = () => change("toc", select.value);
  return el("label", {}, "目次", select);
};

const section = (title, ...children) => el("section", {}, el("h2", { textContent: title }), ...children);

const fillPanel = (panel) => {
  const css = el("textarea", {
    value: settings.css, spellcheck: false, ariaLabel: "自分の CSS", placeholder: ":root { --link: #d6336c; }\nmain h2 { border: 0; }",
    oninput: () => change("css", css.value),
  });
  const reset = el("button", {
    type: "button", textContent: "すべて初期値に戻す",
    onclick: () => {
      settings = { ...DEFAULTS };
      apply();
      save();
      fillPanel(panel);
    },
  });
  panel.replaceChildren(
    section("テーマ", themeTiles()),
    section("文字", fontSelect("font", "本文", FONTS), fontSelect("codeFont", "コード", CODE_FONTS), range("size"), range("leading"), range("spacing")),
    section("配置", range("width"), tocSelect(), check("stripes"), check("wrap")),
    section("自分の CSS", css),
    el("footer", {}, reset),
  );
};

apply();
systemDark.addEventListener("change", apply);
document.addEventListener("DOMContentLoaded", () => {
  const panel = document.getElementById("panel");
  fillPanel(panel);
  // <picture> elements exist only now.
  apply();
});
