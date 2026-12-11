// The settings panel. It stands beside the document, which is its preview:
// a theme under the pointer is shown on the whole page before it is chosen.
"use strict";

(() => {
  // Made for code, Japanese included. mdv brings these (fonts.css).
  const BUNDLED = [
    ["UDEV Gothic 35LG", "UDEV Gothic 35", "JetBrains Mono ＋ BIZ UDゴシック"],
    ["UDEV Gothic LG", "UDEV Gothic", "半角1：全角2。罫線や表の桁がそろう"],
    ["PlemolJP35", "PlemolJP 35", "IBM Plex Mono ＋ IBM Plex Sans JP"],
    ["Moralerspace Neon", "Moralerspace Neon", "Monaspace Neon ＋ IBM Plex Sans JP"],
    ["HackGen35", "白源 35", "Hack ＋ 源柔ゴシック"],
  ];
  const MAC = [
    ["ui-monospace", "SF Mono"], ["Menlo", "Menlo"], ["Monaco", "Monaco"], ["BIZ UDGothic", "BIZ UDゴシック"], ["PT Mono", "PT Mono"],
    ["Hiragino Sans", "ヒラギノ角ゴ"], ["Hiragino Maru Gothic ProN", "ヒラギノ丸ゴ"], ["Hiragino Mincho ProN", "ヒラギノ明朝"],
    ["YuGothic", "游ゴシック"], ["YuMincho", "游明朝"],
  ];
  const RANGES = {
    size: { label: "文字の大きさ", min: 12, max: 26, step: 1, show: (v) => `${v}px` },
    leading: { label: "行の高さ", min: 1.2, max: 2.4, step: 0.05, show: (v) => v.toFixed(2) },
    spacing: { label: "文字の間隔", min: 0, max: 0.15, step: 0.01, show: (v) => v.toFixed(2) },
    width: { label: "本文の幅", min: 600, max: mdv.WIDTH_MAX, step: 20, show: (v) => (v >= mdv.WIDTH_MAX ? "最大" : `${v}px`) },
  };
  const MAIN_COLORS = [["bg", "背景"], ["ink", "文字"], ["link", "リンク"]];
  const MORE_COLORS = [
    ["soft", "控えめな文字"], ["faint", "コードの背景"], ["line", "罫線"],
    ["kw", "予約語"], ["str", "文字列"], ["num", "数値"], ["fn", "関数"], ["type", "型"], ["attr", "属性・変数"],
    ["note", "補足"], ["tip", "ヒント"], ["important", "重要"], ["warning", "警告"], ["caution", "注意"],
  ];
  const READABLE = 4.5;

  const panel = document.getElementById("panel");
  const gear = document.getElementById("gear");

  const el = (tag, props = {}, ...children) => {
    const { data, style, ...rest } = props;
    const node = Object.assign(document.createElement(tag), rest);
    Object.assign(node.dataset, data);
    for (const [name, value] of Object.entries(style ?? {})) node.style.setProperty(name, value);
    node.append(...children);
    return node;
  };

  // Fixed shapes, so markup is safe here.
  const icon = (path) => {
    const box = document.createElement("span");
    box.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    return box.firstChild;
  };
  const UNDO = "M8 5 3.5 9.5 8 14M4 9.5h10a6 6 0 0 1 0 12h-3";
  const CLOSE = "M5.5 5.5l13 13M18.5 5.5l-13 13";

  // Every control says how to show the settings again, after an undo for one.
  let syncs = [];
  const synced = (node, sync) => {
    syncs.push(sync);
    sync();
    return node;
  };

  const section = (title, ...children) => el("section", {}, el("h2", { textContent: title }), ...children);

  const choice = (label, options, get, set) => {
    const name = `choice-${label}`;
    const inputs = options.map(([value]) => el("input", { type: "radio", name, value, onchange: () => set(value) }));
    const items = options.map(([, text], i) => el("label", {}, inputs[i], el("span", { textContent: text })));
    const group = el("div", { className: "choice", role: "radiogroup", ariaLabel: label }, ...items);
    return synced(group, () => { for (const input of inputs) input.checked = input.value === get(); });
  };

  const range = (key) => {
    const { label, min, max, step, show } = RANGES[key];
    const output = el("output");
    const input = el("input", { type: "range", min, max, step });
    input.oninput = () => mdv.change({ [key]: input.valueAsNumber }, key);
    const reset = el("button", { type: "button", className: "back", textContent: "↺", title: "初期値に戻す", ariaLabel: `${label}を初期値に戻す`, onclick: () => mdv.change({ [key]: mdv.DEFAULTS[key] }) });
    const row = el("div", { className: "range" }, el("label", {}, label, input), output, reset);
    return synced(row, () => {
      const value = mdv.settings[key];
      input.value = value;
      output.textContent = show(value);
      input.style.setProperty("--at", `${((value - min) / (max - min)) * 100}%`);
      reset.disabled = value === mdv.DEFAULTS[key];
    });
  };

  const toggle = (key, label) => {
    const input = el("input", { type: "checkbox", role: "switch", onchange: () => mdv.change({ [key]: input.checked }) });
    return synced(el("label", { className: "switch" }, label, input), () => { input.checked = mdv.settings[key]; });
  };

  // ── Themes ──

  // A page in miniature, in the theme's own colors.
  const card = (theme) => {
    const lines = (...names) => el("span", { className: "row" }, ...names.map((n) => el("i", { className: n })));
    const colors = theme.base ? Object.fromEntries(Object.entries(mdv.colorsOf(theme)).map(([c, v]) => [`--${c}`, v])) : {};
    const input = el("input", { type: "radio", name: "theme", value: theme.id });
    const mini = el("span", { className: "mini", ariaHidden: "true" },
      el("b", { textContent: "あア Aa" }), lines("text long"), lines("text", "link"),
      el("span", { className: "block" }, lines("kw", "fn", "text"), lines("type", "str")));
    const node = el("label", { className: "card", data: { theme: theme.base ?? theme.id, scheme: theme.scheme }, style: colors }, input, mini, el("span", { className: "name", textContent: theme.name }));
    input.onchange = () => pick(theme);
    node.onpointerenter = () => later(() => mdv.preview(theme), 70);
    return synced(node, () => {
      const { mode } = mdv.settings;
      input.checked = mdv.current().id === theme.id;
      // With the system in charge, the theme of the other half of the day is marked too.
      node.classList.toggle("waiting", mode === "auto" && !input.checked && mdv.settings[theme.scheme] === theme.id);
    });
  };

  let timer;
  const later = (act, ms) => {
    clearTimeout(timer);
    timer = setTimeout(act, ms);
  };

  const pick = (theme) => {
    clearTimeout(timer);
    const { mode } = mdv.settings;
    mdv.change({ [theme.scheme]: theme.id, mode: mode === "auto" ? mode : theme.scheme });
    if (mode === "auto" && theme.scheme !== mdv.systemScheme()) {
      mdv.say(`「${theme.name}」は Mac が${theme.scheme === "dark" ? "ダーク" : "ライト"}のときに使います`, 5000);
    }
  };

  const cards = (scheme) => {
    const grid = el("div", { className: "cards", role: "radiogroup", ariaLabel: scheme === "dark" ? "ダークのテーマ" : "ライトのテーマ" });
    grid.onpointerleave = () => later(() => mdv.preview(null), 70);
    grid.append(...mdv.themes().filter((t) => t.scheme === scheme).map(card));
    return grid;
  };

  // ── A theme of one's own ──

  const updateOwn = (theme, patch, sliding) => {
    const next = { ...theme, ...patch };
    const own = mdv.settings.own.map((t) => (t.id === theme.id ? { id: t.id, base: t.base, name: next.name, colors: next.colors } : t));
    // A background turned dark moves the theme to the other half.
    const scheme = mdv.schemeOf(next);
    mdv.change({ own, [scheme]: theme.id, mode: mdv.settings.mode === "auto" ? "auto" : scheme }, sliding);
  };

  const copyTheme = () => {
    const from = mdv.current();
    const names = new Set(mdv.themes().map((t) => t.name));
    let name = `${from.name} 改`;
    for (let n = 2; names.has(name); n += 1) name = `${from.name} 改${n}`;
    const theme = { id: `own-${Date.now().toString(36)}`, name, base: from.base ?? from.id, colors: { ...from.colors } };
    mdv.change({ own: [...mdv.settings.own, theme], [from.scheme]: theme.id });
    build();
    panel.querySelector(".editor input").select();
  };

  const removeTheme = (theme) => {
    mdv.change({ own: mdv.settings.own.filter((t) => t.id !== theme.id), [theme.scheme]: theme.base });
    build();
    mdv.say(`「${theme.name}」を消しました（右上の矢印で戻せます）`, 5000);
  };

  // The nearest color of the same hue that can be read, toward black or white.
  const readable = (color, grounds) => {
    const worst = (c) => Math.min(...grounds.map((g) => mdv.contrast(c, g)));
    const end = worst("#000000") > worst("#ffffff") ? "#000000" : "#ffffff";
    for (let share = 1; share > 0; share -= 0.04) {
      const next = mdv.mix(color, end, share);
      if (worst(next) >= READABLE) return next;
    }
    return end;
  };

  const editor = () => {
    const theme = mdv.current();
    if (!theme.base) return el("button", { type: "button", className: "wide", textContent: `「${theme.name}」を元に自分のテーマを作る`, onclick: copyTheme });
    const set = (patch, sliding) => updateOwn(mdv.current(), { colors: { ...mdv.current().colors, ...patch } }, sliding);
    const well = ([key, label]) => {
      const input = el("input", { type: "color", oninput: () => set({ [key]: input.value }, `color ${key}`) });
      return synced(el("label", { className: "well" }, input, label), () => { input.value = mdv.colorsOf(mdv.current())[key]; });
    };
    const low = () => {
      const all = mdv.colorsOf(mdv.current());
      const grounds = [all.bg, all.faint];
      return [...MAIN_COLORS, ...MORE_COLORS].filter(([k]) => !["bg", "faint", "line"].includes(k))
        .filter(([k]) => grounds.some((g) => mdv.contrast(all[k], g) < READABLE)).map(([k, label]) => ({ k, label, fixed: readable(all[k], grounds) }));
    };
    const note = el("p", { className: "reading" });
    const fix = el("button", { type: "button", textContent: "読みやすい色に直す", onclick: () => set(Object.fromEntries(low().map(({ k, fixed }) => [k, fixed]))) });
    synced(note, () => {
      const found = low();
      note.textContent = found.length === 0 ? "どの文字も読みやすい濃さです" : `背景に近くて読みにくい色: ${found.map((f) => f.label).join("、")}`;
      fix.hidden = found.length === 0;
    });
    const name = el("input", { type: "text", value: theme.name, maxLength: 20, ariaLabel: "テーマの名前" });
    name.onchange = () => {
      updateOwn(mdv.current(), { name: name.value.trim() || theme.name });
      build();
    };
    return el("div", { className: "editor" },
      el("div", { className: "bar" }, name,
        el("button", { type: "button", textContent: "複製", onclick: copyTheme }),
        el("button", { type: "button", textContent: "消す", onclick: () => removeTheme(theme) })),
      el("div", { className: "wells" }, ...MAIN_COLORS.map(well)),
      el("details", {}, el("summary", { textContent: "細かい色" }), el("div", { className: "wells" }, ...MORE_COLORS.map(well))),
      note, fix);
  };

  // ── Fonts ──

  let target = "both";
  let installed = [];
  let onlyMono = true;
  let search = "";

  // A font that is missing is drawn in the fallback, so two fallbacks tell.
  const pen = document.createElement("canvas").getContext("2d");
  const widthIn = (font, text) => {
    pen.font = font;
    return pen.measureText(text).width;
  };
  const exists = (name) => name === "ui-monospace"
    || ["serif", "monospace"].some((other) => widthIn(`20px ${mdv.family(name)}, ${other}`, "mmmIIIあア01") !== widthIn(`20px ${other}`, "mmmIIIあア01"));
  const isMono = (name) => Math.abs(widthIn(`20px ${mdv.family(name)}, serif`, "iiii") - widthIn(`20px ${mdv.family(name)}, serif`, "MMMM")) < 0.1;

  const setFont = (name) => mdv.change({ both: { font: name, codeFont: name }, font: { font: name }, codeFont: { codeFont: name } }[target]);

  const fontRow = ([name, title, about = ""]) => {
    const input = el("input", { type: "radio", name: "font", value: name, onchange: () => setFont(name) });
    const used = el("span", { className: "used" });
    const face = { "font-family": `${mdv.family(name)}, "Hiragino Sans"` };
    const node = el("label", { className: "font" }, input,
      el("span", { className: "title" }, el("b", { textContent: title, style: face }), used),
      el("span", { className: "sample", textContent: "永あア漢字 0Oo 1Il {} => !=", style: { ...face, "font-feature-settings": mdv.features(name) } }),
      ...(about === "" ? [] : [el("small", { textContent: about })]));
    return synced(node, () => {
      const { font, codeFont } = mdv.settings;
      used.textContent = [font === name && "本文", codeFont === name && "コード"].filter(Boolean).join("・");
      input.checked = target === "codeFont" ? codeFont === name : font === name && (target === "font" || codeFont === name);
    });
  };

  const readInstalled = async () => {
    try {
      installed = [...new Set((await queryLocalFonts()).map((f) => f.family))].map((name) => ({ name, mono: isMono(name) }));
      if (installed.length === 0) throw new Error("none");
      build();
      panel.querySelector(".search input").focus();
    } catch {
      mdv.say("ブラウザがフォントの一覧を許可していません", 6000);
    }
  };

  const fonts = () => {
    const listed = el("div", { className: "fonts", role: "radiogroup", ariaLabel: "フォント" });
    const own = [mdv.settings.font, mdv.settings.codeFont];
    const known = new Set([...BUNDLED, ...MAC].map(([name]) => name));
    const fill = () => {
      const found = installed.filter((f) => !known.has(f.name) && (f.mono || !onlyMono)).map((f) => [f.name, f.name]);
      const others = own.filter((name) => !known.has(name) && !found.some(([n]) => n === name)).map((name) => [name, name]);
      const matching = [...BUNDLED, ...MAC.filter(([name]) => exists(name)), ...others, ...found]
        .filter((row) => row.some((text) => text.toLowerCase().includes(search.toLowerCase())));
      listed.replaceChildren(...matching.map(fontRow));
    };
    fill();
    const find = el("input", { type: "search", placeholder: `${installed.length} 個のフォントから探す`, value: search, ariaLabel: "フォントを探す" });
    find.oninput = () => {
      search = find.value;
      fill();
    };
    const mono = el("input", { type: "checkbox", checked: onlyMono });
    mono.onchange = () => {
      onlyMono = mono.checked;
      fill();
    };
    const more = installed.length > 0
      ? [el("div", { className: "search" }, find, el("label", {}, mono, "等幅だけ"))]
      : [];
    const all = "queryLocalFonts" in window && installed.length === 0
      ? [el("button", { type: "button", className: "wide", textContent: "この Mac に入っているフォントも出す", onclick: readInstalled })]
      : [];
    const where = choice("フォントを変える場所", [["both", "本文とコード"], ["font", "本文だけ"], ["codeFont", "コードだけ"]], () => target, (value) => {
      target = value;
      for (const sync of syncs) sync();
    });
    return [where, ...more, listed, ...all];
  };

  // ── The panel ──

  const build = () => {
    const from = panel.querySelector(".body")?.scrollTop ?? 0;
    syncs = [];
    const back = el("button", { type: "button", className: "icon", title: "ひとつ前に戻す", ariaLabel: "ひとつ前に戻す", onclick: () => { mdv.undo(); build(); } }, icon(UNDO));
    synced(back, () => { back.disabled = !mdv.canUndo; });
    const css = el("textarea", { spellcheck: false, ariaLabel: "自分の CSS", placeholder: ":root { --link: #d6336c; }\nmain h2 { border: 0; }", oninput: () => mdv.change({ css: css.value }, "css") });
    const reset = () => {
      mdv.change({ ...mdv.DEFAULTS, own: mdv.settings.own });
      build();
      mdv.say("初期値に戻しました（右上の矢印で戻せます）", 5000);
    };
    const body = el("div", { className: "body" },
      section("テーマ",
        choice("明るさ", [["auto", "Mac に合わせる"], ["light", "ライト"], ["dark", "ダーク"]], () => mdv.settings.mode, (mode) => { mdv.change({ mode }); build(); }),
        el("h3", { textContent: "ライト" }), cards("light"), el("h3", { textContent: "ダーク" }), cards("dark"), editor()),
      section("フォント", ...fonts(), toggle("ligatures", "コードブロックで合字を使う（=> や !=）")),
      section("文字と行", range("size"), range("leading"), range("spacing")),
      section("配置", range("width"),
        el("div", { className: "line" }, "目次", choice("目次", [["left", "左"], ["right", "右"], ["none", "なし"]], () => mdv.settings.toc, (toc) => mdv.change({ toc }))),
        toggle("stripes", "表の行を縞模様にする"), toggle("wrap", "コードの長い行を折り返す")),
      section("自分の CSS", synced(css, () => { if (css.value !== mdv.settings.css) css.value = mdv.settings.css; })),
      el("button", { type: "button", className: "wide", textContent: "すべて初期値に戻す", onclick: reset }));
    panel.replaceChildren(
      el("div", { className: "top" }, el("strong", { textContent: "表示の設定" }), back,
        el("button", { type: "button", className: "icon", title: "閉じる（Esc）", ariaLabel: "閉じる", onclick: () => open(false) }, icon(CLOSE))),
      body);
    body.scrollTop = from;
  };

  const isOpen = () => document.documentElement.dataset.panel === "open";
  const open = (yes) => {
    if (yes && panel.childElementCount === 0) build();
    clearTimeout(timer);
    mdv.preview(null);
    mdv.keepPlace(() => { document.documentElement.dataset.panel = yes ? "open" : "closed"; });
    panel.inert = !yes;
    gear.ariaExpanded = String(yes);
    // A save reloads the page; the panel is still open after it.
    sessionStorage.setItem("panel", yes ? "open" : "closed");
    if (!yes) gear.focus();
  };

  // The editor belongs to one theme, so another theme needs another editor.
  let edited = mdv.current().id;
  document.addEventListener("mdv:settings", () => {
    if (panel.childElementCount === 0) return;
    for (const sync of syncs) sync();
    const now = mdv.current();
    if (now.id === edited) return repaintCard(now);
    edited = now.id;
    panel.querySelector(".editor, .editor ~ .wide, .cards ~ .wide")?.replaceWith(editor());
  });
  const repaintCard = (theme) => {
    if (!theme.base) return;
    const node = panel.querySelector(`input[value="${CSS.escape(theme.id)}"]`)?.closest(".card");
    if (node?.dataset.scheme !== theme.scheme) return build();
    for (const [c, v] of Object.entries(mdv.colorsOf(theme))) node.style.setProperty(`--${c}`, v);
  };

  gear.onclick = () => open(!isOpen());
  document.getElementById("daynight").onclick = () => {
    mdv.change({ mode: mdv.current().scheme === "dark" ? "light" : "dark" });
  };
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) return open(false);
    if (e.key !== "," || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.target.closest("input:not([type=radio], [type=checkbox], [type=range]), textarea")) return;
    open(!isOpen());
  });
  if (sessionStorage.getItem("panel") === "open") open(true);
})();
