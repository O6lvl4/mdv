// The reader's settings: read and applied here before the page is drawn,
// changed by panel.js. The mdv command keeps them in a file and writes them into
// the page it serves; anywhere else this browser keeps them.
"use strict";

const mdv = (() => {
  const THEMES = [
    { id: "light", name: "ライト", scheme: "light" }, { id: "sepia", name: "セピア", scheme: "light" }, { id: "green", name: "若葉", scheme: "light" },
    { id: "sakura", name: "桜", scheme: "light" }, { id: "mist", name: "霧", scheme: "light" },
    { id: "dark", name: "ダーク", scheme: "dark" }, { id: "charcoal", name: "炭火", scheme: "dark" }, { id: "nord", name: "ノルド", scheme: "dark" },
    { id: "plum", name: "プラム", scheme: "dark" }, { id: "black", name: "ブラック", scheme: "dark" },
  ];
  const COLORS = ["bg", "ink", "soft", "line", "faint", "link", "note", "tip", "important", "warning", "caution", "kw", "str", "num", "fn", "type", "attr"];
  // mode is "auto", "light" or "dark"; light and dark name the theme for each.
  // A theme in `own` is { id, name, base, colors }: what it changes about base.
  const DEFAULTS = {
    mode: "auto", light: "light", dark: "dark", own: [],
    font: "UDEV Gothic 35LG", codeFont: "UDEV Gothic LG", ligatures: true, size: 16, leading: 1.75, spacing: 0,
    width: 980, toc: "left", stripes: false, wrap: false, css: "",
  };
  const WIDTH_MAX = 1800;
  const HEX = /^#[0-9a-f]{6}$/i;

  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  // ── Colors ──

  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toHex = (values) => `#${values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  const mix = (a, b, share) => toHex(channels(a).map((v, i) => v * share + channels(b)[i] * (1 - share)));
  const luminance = (hex) => {
    const [r, g, b] = channels(hex).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };

  // A hidden element in a theme tells that theme's colors, whatever the page shows now.
  const probe = document.createElement("i");
  document.head.append(probe);
  const builtIn = (id) => {
    probe.dataset.theme = id;
    const style = getComputedStyle(probe);
    return Object.fromEntries(COLORS.map((c) => {
      const value = style.getPropertyValue(`--${c}`).trim();
      return [c, HEX.test(value) ? value : toHex(value.match(/[\d.]+/g).slice(0, 3).map(Number))];
    }));
  };

  // The quiet colors follow the background and the text until they are chosen themselves.
  const colorsOf = (theme) => {
    if (!theme.base) return builtIn(theme.id);
    const all = { ...builtIn(theme.base), ...theme.colors };
    if (!theme.colors.bg && !theme.colors.ink) return all;
    return { ...all, soft: mix(all.ink, all.bg, 0.7), line: mix(all.ink, all.bg, 0.2), faint: mix(all.ink, all.bg, 0.06), ...theme.colors };
  };

  // ── Reading what was saved ──

  const isOwn = (t) => typeof t?.id === "string" && typeof t.name === "string" && THEMES.some((b) => b.id === t.base)
    && typeof t.colors === "object" && t.colors !== null && Object.entries(t.colors).every(([c, v]) => COLORS.includes(c) && HEX.test(v));

  // A value of another type, from an older version or an edit by hand, is the default.
  const read = (text) => {
    let saved = {};
    try {
      saved = JSON.parse(text) ?? {};
    } catch {
      // An unreadable file is no settings.
    }
    const same = (a, b) => typeof a === typeof b && Array.isArray(a) === Array.isArray(b);
    const known = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, same(saved[k], d) ? saved[k] : d]));
    // 0.2.0 kept one theme for both day and night, and "" for the standard font.
    const only = THEMES.find((t) => t.id === saved.theme);
    if (only && saved.mode === undefined) Object.assign(known, { mode: only.scheme, [only.scheme]: only.id });
    return { ...known, own: known.own.filter(isOwn), font: known.font || DEFAULTS.font, codeFont: known.codeFont || DEFAULTS.codeFont };
  };

  const KEY = "mdv.settings";
  const served = root.dataset.settings !== undefined;
  const saved = () => {
    try {
      return localStorage.getItem(KEY) ?? "{}";
    } catch {
      return "{}";
    }
  };
  let settings = read(served ? root.dataset.settings : saved());

  const schemeOf = (own) => (luminance(colorsOf(own).bg) > 0.18 ? "light" : "dark");
  const themes = () => [...THEMES, ...settings.own.map((t) => ({ ...t, scheme: schemeOf(t) }))];
  const systemScheme = () => (systemDark.matches ? "dark" : "light");
  const current = () => {
    const scheme = settings.mode === "auto" ? systemScheme() : settings.mode;
    return themes().find((t) => t.id === settings[scheme]) ?? THEMES.find((t) => t.id === scheme);
  };

  // ── Applying ──

  let previewed = null;
  const shown = () => previewed ?? current();
  const userStyle = document.createElement("style");
  document.head.append(userStyle);

  // Moralerspace keeps its ligatures in stylistic sets; the others need no asking.
  const features = (font) => (font.startsWith("Moralerspace")
    ? ["calt", "liga", ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `ss0${n}`)].map((f) => `"${f}"`).join(", ") : "normal");
  const family = (name) => (name === "ui-monospace" ? name : `"${name.replace(/["\\]/g, "")}"`);

  // <picture> follows the chosen theme, not only the system.
  const followPictures = (within) => {
    for (const source of within.querySelectorAll("picture source")) {
      source.dataset.media ??= source.media;
      const asked = /prefers-color-scheme:\s*(dark|light)/.exec(source.dataset.media)?.[1];
      if (asked) source.media = asked === shown().scheme ? "all" : "not all";
    }
  };

  const applyTheme = () => {
    const theme = shown();
    const own = theme.base ? colorsOf(theme) : {};
    Object.assign(root.dataset, { theme: theme.base ?? theme.id, scheme: theme.scheme });
    for (const c of COLORS) root.style.setProperty(`--${c}`, own[c] ?? "");
    followPictures(document);
    document.querySelector("meta[name=theme-color]").content = colorsOf(theme).bg;
    document.dispatchEvent(new CustomEvent("mdv:theme", { detail: { preview: previewed !== null } }));
  };

  const apply = () => {
    const set = (name, value) => root.style.setProperty(name, value);
    set("--font", `${family(settings.font)}, "Hiragino Sans", sans-serif`);
    set("--code-font", `${family(settings.codeFont)}, ui-monospace, "Hiragino Sans", monospace`);
    set("--code-features", features(settings.codeFont));
    set("--size", `${settings.size}px`);
    set("--leading", settings.leading);
    set("--spacing", `${settings.spacing}em`);
    set("--width", settings.width >= WIDTH_MAX ? "none" : `${settings.width}px`);
    Object.assign(root.dataset, { toc: settings.toc, stripes: settings.stripes, wrap: settings.wrap, ligatures: settings.ligatures });
    userStyle.textContent = settings.css;
    applyTheme();
  };

  // The line being read stays where it is while the text around it changes size:
  // the block under the header, and how far into it.
  const LINE = 90;
  const keepPlace = (act) => {
    const held = scrollY === 0 ? undefined : [...(document.querySelector("main")?.children ?? [])].find((e) => e.getBoundingClientRect().bottom > LINE);
    if (!held) return act();
    const before = held.getBoundingClientRect();
    const into = before.height === 0 ? 0 : (LINE - before.top) / before.height;
    act();
    const after = held.getBoundingClientRect();
    scrollBy({ top: after.top + Math.max(0, into) * after.height - Math.max(LINE, before.top), behavior: "instant" });
  };

  // ── Changing ──

  // What needs no answer goes away by itself; a failure stays, in red.
  const say = (text, time = 0) => {
    const note = document.getElementById("state");
    note.textContent = text;
    note.className = time > 0 ? "told" : "";
    if (time > 0) setTimeout(() => { if (note.textContent === text) note.textContent = ""; }, time);
  };

  const call = (options) => fetch("-/settings", { ...options, headers: { "X-Mdv": "settings" } });

  let waiting = null;
  const send = async () => {
    clearTimeout(waiting);
    waiting = null;
    const text = JSON.stringify(settings, null, 2);
    try {
      if (!served) return localStorage.setItem(KEY, text);
      // keepalive: a change right before the page is left still arrives.
      const response = await call({ method: "POST", keepalive: true, body: text });
      if (!response.ok) say("設定を保存できませんでした");
    } catch {
      say(served ? "設定を保存できませんでした（mdv が止まっています）" : "このブラウザでは設定を保存できません");
    }
  };

  const replace = (next) => {
    settings = next;
    previewed = null;
    keepPlace(apply);
    document.dispatchEvent(new Event("mdv:settings"));
  };
  const commit = (next) => {
    replace(next);
    clearTimeout(waiting);
    waiting = setTimeout(send, 300);
  };

  // Every change is one step back, and so is one whole drag (`sliding` names it).
  const past = [];
  let last = { sliding: "", at: 0 };
  const change = (patch, sliding = "") => {
    const now = performance.now();
    if (sliding === "" || sliding !== last.sliding || now - last.at > 1000) past.push(settings);
    last = { sliding, at: now };
    commit({ ...settings, ...patch });
  };
  const undo = () => {
    if (past.length === 0) return;
    last = { sliding: "", at: 0 };
    commit(past.pop());
  };

  const preview = (theme) => {
    if (theme?.id === previewed?.id) return;
    previewed = theme;
    applyTheme();
  };

  apply();
  systemDark.addEventListener("change", apply);
  addEventListener("pagehide", () => { if (waiting !== null) send(); });
  // Another window, of this mdv or another, may have changed them meanwhile.
  addEventListener("focus", async () => {
    if (waiting !== null) return;
    try {
      const next = read(served ? await (await call({})).text() : saved());
      if (waiting === null && JSON.stringify(next) !== JSON.stringify(settings)) replace(next);
    } catch {
      // mdv has stopped; the watch in app.js says so.
    }
  });
  // Paper is white.
  addEventListener("beforeprint", () => preview(THEMES[0]));
  addEventListener("afterprint", () => preview(null));
  document.addEventListener("DOMContentLoaded", () => {
    requestAnimationFrame(() => { root.dataset.ready = ""; });
  });

  return {
    DEFAULTS, COLORS, WIDTH_MAX, get settings() { return settings; }, get canUndo() { return past.length > 0; },
    themes, schemeOf, current, shown, systemScheme, colorsOf, contrast, mix, family, features, keepPlace, followPictures, served, say, change, undo, preview,
  };
})();
