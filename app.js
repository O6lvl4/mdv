// Opening and moving between documents. What a file is made of is sources.js,
// what it looks like is document.js; the address of a page names both the
// source (`open`) and the path in it (`at`), so a reload and "back" work.

import { init, to_html } from "./core.js";
import { finish } from "./document.js";
import {
  encodePath, extension, FileSource, FilesSource, folderOf, FolderSource, forget, giveBackBefore, isMarkdown, lendTo, Missing, opened, readEntries, remember, resolve,
  SampleSource, ServerSource,
} from "./sources.js";

const main = document.getElementById("main");
const toc = document.getElementById("toc");
const crumbs = document.getElementById("crumbs");
const ready = init();
const canPick = "showOpenFilePicker" in window;
// A phone has no folder to give and nothing to drop.
const byHand = matchMedia("(pointer: coarse)").matches;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// What the page shows. `source` is null on the start page.
let view = { source: null, path: "", stamp: null };

const address = (source, path, hash = "") => {
  const open = source.id ? `open=${encodeURIComponent(source.id)}&` : "";
  return `?${open}at=${encodePath(path)}${hash}`;
};

// ── The document ──

const isElsewhere = (link) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(link);
// The path of a link, and what follows it: "a.svg#gh-dark-mode-only".
const cut = (link) => {
  const [, path, rest] = /^([^?#]*)(?:\?[^#]*)?(#.*)?$/.exec(link) ?? [null, link, ""];
  return { path, rest: rest ?? "" };
};

/// Points every link and image of a document at its source, before the page has
/// seen it: a relative address is never asked of the site that serves mdv.
const connect = async (body, source, from) => {
  let missing = 0;
  for (const a of body.querySelectorAll("a[href]")) {
    const link = a.getAttribute("href");
    if (link.startsWith("#")) continue;
    if (isElsewhere(link)) {
      Object.assign(a, { target: "_blank", rel: "noopener noreferrer" });
      continue;
    }
    const { path, rest } = cut(link);
    const to = path === "" ? from : resolve(from, path);
    if (to === null || (source.alone && to !== from)) {
      a.removeAttribute("href");
      a.title = to === null ? "開いたフォルダの外にあります" : "フォルダを開くと読めます";
      missing += 1;
      continue;
    }
    a.href = address(source, to, rest);
    a.dataset.at = to;
  }
  const point = async (node, name) => {
    const link = node.getAttribute(name);
    if (link.startsWith("data:") || isElsewhere(link)) return;
    node.removeAttribute(name);
    const { path, rest } = cut(link);
    const to = resolve(from, path);
    const url = to === null ? null : await source.image(to).catch(() => null);
    const isMissing = () => {
      node.classList.add("missing");
      node.title = `${link} を読めません`;
    };
    if (url === null) {
      missing += 1;
      return isMissing();
    }
    node.addEventListener("error", isMissing);
    node.setAttribute(name, `${url}${rest}`);
  };
  // A srcset may list several; the first is enough for a reader.
  for (const s of body.querySelectorAll("source[srcset]")) s.setAttribute("srcset", s.getAttribute("srcset").split(",")[0].trim().split(/\s+/)[0]);
  await Promise.all([
    ...[...body.querySelectorAll("img[src]")].map((n) => point(n, "src")),
    ...[...body.querySelectorAll("source[srcset]")].map((n) => point(n, "srcset")),
  ]);
  return missing;
};

const inertBody = (html) => new DOMParser().parseFromString(html, "text/html").body;

const entry = (source, path, name) => {
  const a = el("a", { href: address(source, path), textContent: name });
  a.dataset.at = path;
  return el("li", {}, a);
};

const folderBody = (source, path, { dirs, files }) => {
  const inside = (name) => (path === "" ? name : `${path}/${name}`);
  const items = [...dirs.map((d) => entry(source, inside(d), `${d}/`)), ...files.map((f) => entry(source, inside(f), f))];
  return el("div", {},
    el("h1", { textContent: path.split("/").at(-1) || source.name }),
    items.length === 0 ? el("p", { textContent: "Markdown のファイルはありません" }) : el("ul", { className: "files" }, ...items));
};

const codeBody = (path, text) => {
  if (text.includes("\0")) return el("div", {}, el("p", { textContent: `${path} は文字のファイルではないので表示できません` }));
  return el("div", {}, el("pre", {}, el("code", { className: `language-${extension(path)}`, textContent: text })));
};

const bodyOf = async (source, path, found) => {
  if (found.dirs) return { body: folderBody(source, path, found), missing: 0 };
  if (!isMarkdown(path)) return { body: codeBody(path, found.text), missing: 0 };
  await ready;
  const body = inertBody(to_html(found.text));
  return { body, missing: await connect(body, source, path) };
};

const showCrumbs = (source, path) => {
  const link = (to, text) => {
    const a = el("a", { href: address(source, to), textContent: text });
    a.dataset.at = to;
    return a;
  };
  const parts = path.split("/").filter((p) => p !== "");
  const places = [
    ...(mdv.served ? [] : [el("a", { href: "./", textContent: "mdv", title: "最初の画面" })]),
    ...(source?.name ? [link("", source.name)] : []),
    ...(source ? parts.map((part, i) => link(parts.slice(0, i + 1).join("/"), part)) : []),
  ];
  crumbs.replaceChildren(...places.flatMap((p, i) => (i === 0 ? [p] : [el("span", { textContent: "/" }), p])));
};

const toHash = (hash) => {
  const target = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  target?.scrollIntoView();
  return target !== null;
};

let turn = 0;
/// Shows a path of a source. `go` says what the address does: "push", "replace" or "keep".
const show = async (source, path, { go = "push", hash = "", y = 0 } = {}) => {
  turn += 1;
  const mine = turn;
  lendTo(mine);
  const same = source === view.source && path === view.path;
  let found;
  let made;
  try {
    found = await source.open(path);
    made = await bodyOf(source, path, found);
  } catch (error) {
    if (mine !== turn) return;
    if (!(error instanceof Missing)) return failed(error);
    made = { body: el("div", {}, el("h1", { textContent: "見つかりません" }), el("p", { textContent: error.message })), missing: 0 };
  }
  if (mine !== turn) return;
  if (go === "push") history.pushState({ y: 0 }, "", address(source, path, hash));
  if (go === "replace") history.replaceState({ y }, "", address(source, path, hash));
  view = { source, path, stamp: found?.stamp ?? null };
  // The page keeps its height while it changes, so that the place read does not move.
  main.style.minHeight = same ? `${main.offsetHeight}px` : "";
  Object.assign(main, { className: "" }).dataset.page = "document";
  main.replaceChildren(...made.body.childNodes);
  giveBackBefore(mine);
  mdv.followPictures(main);
  showCrumbs(source, path);
  const heading = finish(main, toc);
  document.title = heading || path.split("/").at(-1) || source.name;
  if (source.alone && made.missing > 0) main.prepend(wholeFolder(source));
  if (!toHash(hash) || y > 0) scrollTo({ top: y, behavior: "instant" });
  setTimeout(() => { main.style.minHeight = ""; }, 1500);
};

const failed = (error) => {
  if (error.name === "AbortError") return;
  mdv.say(error.name === "NotAllowedError" ? "読む許可がありません" : `開けませんでした: ${error.message}`);
};

// ── Opening ──

const leave = async (handle) => {
  if ((await handle.queryPermission({ mode: "read" })) === "granted") return true;
  return (await handle.requestPermission({ mode: "read" })) === "granted";
};

const openFolder = async (handle, path = "") => show(new FolderSource(handle, await remember(handle)), path);

/// A file opens inside its folder when that has been opened before, so its
/// images and links work; alone otherwise.
const openFile = async (handle, go = "push") => {
  const home = await folderOf(handle);
  if (home && (await home.record.handle.queryPermission({ mode: "read" })) === "granted") {
    return show(new FolderSource(home.record.handle, await remember(home.record.handle)), home.path, { go });
  }
  return show(new FileSource(handle, await remember(handle)), handle.name, { go });
};

const openHandle = (handle) => (handle.kind === "directory" ? openFolder(handle) : openFile(handle));

const openFiles = (files) => {
  // A single folder at the top is the root, and its name the name of the source.
  const tops = new Set([...files.keys()].map((p) => p.split("/")[0]));
  const [top] = tops;
  const isFolder = tops.size === 1 && ![...files.keys()].includes(top);
  const inside = isFolder ? new Map([...files].map(([p, f]) => [p.slice(top.length + 1), f])) : files;
  const source = new FilesSource(inside, isFolder ? top : "", !isFolder && files.size === 1);
  const documents = [...inside.keys()].filter(isMarkdown);
  return show(source, !isFolder && documents.length > 0 ? documents[0] : !isFolder && files.size === 1 ? top : "");
};

// A browser without the pickers has the file input; it answers once, without later changes.
const askInput = (folder) => new Promise((done) => {
  const input = el("input", { type: "file", multiple: true, webkitdirectory: folder });
  input.onchange = () => done(new Map([...input.files].filter((f) => !/(^|\/)(\.|node_modules\/)/.test(f.webkitRelativePath)).map((f) => [f.webkitRelativePath || f.name, f])));
  input.click();
});

const chooseFile = async () => {
  if (!canPick) return openFiles(await askInput(false));
  const [handle] = await showOpenFilePicker({ id: "mdv", types: [{ description: "Markdown", accept: { "text/markdown": [".md", ".markdown", ".mdown", ".mkd"] } }] });
  return openFile(handle);
};

const chooseFolder = async () => {
  if (!canPick) return openFiles(await askInput(true));
  return openFolder(await showDirectoryPicker({ id: "mdv" }));
};

const attempt = (act) => async () => {
  try {
    await act();
  } catch (error) {
    failed(error);
  }
};

const wholeFolder = (source) => {
  const open = async () => {
    if (!source.handle || !canPick) return chooseFolder();
    const home = await folderOf(source.handle);
    if (home && (await leave(home.record.handle))) return openFolder(home.record.handle, home.path);
    const handle = await showDirectoryPicker({ startIn: source.handle });
    const parts = await handle.resolve(source.handle);
    if (parts === null) mdv.say(`「${handle.name}」の中に ${source.handle.name} はありません`, 6000);
    return openFolder(handle, parts?.join("/") ?? "");
  };
  return el("p", { className: "bar" }, "この文書は、まわりの画像や文書を参照しています。", el("button", { type: "button", textContent: "フォルダを開いて全部読む", onclick: attempt(open) }));
};

// ── The start page ──

let installing = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installing = e;
  if (main.dataset.page === "start") start();
});
addEventListener("appinstalled", () => { installing = null; });

const when = new Intl.DateTimeFormat("ja", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const recent = (record) => {
  const open = attempt(async () => {
    if (await leave(record.handle)) await openHandle(record.handle);
  });
  const remove = async () => {
    await forget(record.id);
    start();
  };
  return el("li", {},
    el("button", { type: "button", className: "open", onclick: open }, el("b", { textContent: record.kind === "directory" ? `${record.name}/` : record.name }), el("small", { textContent: when.format(record.at) })),
    el("button", { type: "button", className: "gone", textContent: "×", title: "一覧から外す", ariaLabel: `${record.name} を一覧から外す`, onclick: remove }));
};

const start = async () => {
  turn += 1;
  const mine = turn;
  const before = canPick ? await opened() : [];
  if (mine !== turn) return;
  view = { source: null, path: "", stamp: null };
  toc.hidden = true;
  toc.replaceChildren();
  document.title = "mdv";
  showCrumbs(null, "");
  Object.assign(main, { className: "start" }).dataset.page = "start";
  main.replaceChildren(
    el("div", { className: "hero" },
      el("h1", { textContent: "Markdown を読む" }),
      el("p", { textContent: byHand ? "この端末にあるファイルを選んでください" : "ファイルかフォルダを、ここにドロップしてください" }),
      el("div", { className: "ways" },
        el("button", { type: "button", className: "main", textContent: "ファイルを開く", onclick: attempt(chooseFile) }),
        ...(byHand ? [] : [el("button", { type: "button", className: "main", textContent: "フォルダを開く", onclick: attempt(chooseFolder) })])),
      el("p", { className: "quiet", textContent: "文章を貼り付けても読めます。ファイルの中身は、この端末の外に送りません。" })),
    ...(before.length === 0 ? [] : [el("h2", { textContent: "前に開いたもの" }), el("ul", { className: "recent" }, ...before.map(recent))]),
    ...(installing === null ? [] : [el("p", { className: "bar" }, "アプリとして入れると、.md のファイルをダブルクリックで開けます。", el("button", { type: "button", textContent: "アプリとして入れる", onclick: () => installing.prompt() }))]),
    el("p", { className: "quiet" }, el("a", { href: "?open=sample&at=sample.md", textContent: "使える記法の見本を見る" })));
  scrollTo(0, 0);
};

// ── Addresses ──

const sourceOf = async (id) => {
  if (id === "sample") return new SampleSource();
  const record = (await opened()).find((r) => r.id === id);
  if (!record) return null;
  return record.kind === "directory" ? new FolderSource(record.handle, id) : new FileSource(record.handle, id);
};

const askAgain = (source, path, options) => {
  view = { source: null, path: "", stamp: null };
  showCrumbs(null, "");
  Object.assign(main, { className: "start" }).dataset.page = "ask";
  const again = attempt(async () => {
    if (await leave(source.handle)) await show(source, path, options);
  });
  main.replaceChildren(el("div", { className: "hero" }, el("h1", { textContent: source.handle.name }), el("p", { textContent: "もう一度開くには、読む許可が要ります" }),
    el("div", { className: "ways" }, el("button", { type: "button", className: "main", textContent: "開く", onclick: again }))));
};

const route = async (y = 0) => {
  const query = new URLSearchParams(location.search);
  const id = query.get("open") ?? "";
  const path = (query.get("at") ?? "").replace(/^\/+|\/+$/g, "");
  if (!mdv.served && id === "") {
    // Files handed over once have no address of their own; they stay while the page does.
    return view.source?.id === null && query.has("at") ? show(view.source, path, { go: "keep", hash: location.hash, y }) : start();
  }
  const options = { go: "keep", hash: location.hash, y };
  if (view.source?.id === id) {
    if (view.path !== path) return show(view.source, path, options);
    if (y > 0 || !toHash(location.hash)) scrollTo({ top: y, behavior: "instant" });
    return;
  }
  const source = mdv.served ? new ServerSource() : await sourceOf(id);
  if (source === null) return start();
  if (source.handle && (await source.handle.queryPermission({ mode: "read" })) !== "granted") return askAgain(source, path, options);
  return show(source, path, options);
};

history.scrollRestoration = "manual";
let settled;
addEventListener("scroll", () => {
  clearTimeout(settled);
  settled = setTimeout(() => history.replaceState({ y: scrollY }, ""), 120);
}, { passive: true });
addEventListener("popstate", (e) => attempt(() => route(e.state?.y ?? 0))());

document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-at]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  clearTimeout(settled);
  history.replaceState({ y: scrollY }, "");
  attempt(() => show(view.source, a.dataset.at, { hash: a.hash }))();
});

// ── Dropping and pasting ──

if (!mdv.served) {
  const drop = document.getElementById("drop");
  let depth = 0;
  const hover = (by) => {
    depth = Math.max(0, depth + by);
    drop.hidden = depth === 0;
  };
  const holds = (e) => e.dataTransfer?.types.includes("Files");
  addEventListener("dragenter", (e) => { if (holds(e)) hover(1); });
  addEventListener("dragleave", (e) => { if (holds(e)) hover(-1); });
  addEventListener("dragover", (e) => { if (holds(e)) e.preventDefault(); });
  addEventListener("drop", (e) => {
    if (!holds(e)) return;
    e.preventDefault();
    hover(-depth);
    const items = [...e.dataTransfer.items].filter((i) => i.kind === "file");
    // Both are asked now: a drop answers only while it is being handled.
    const handles = "getAsFileSystemHandle" in DataTransferItem.prototype ? items.map((i) => i.getAsFileSystemHandle()) : null;
    const entries = items.map((i) => i.webkitGetAsEntry());
    attempt(async () => {
      if (handles?.length === 1) return openHandle(await handles[0]);
      return openFiles(await readEntries(entries.filter(Boolean)));
    })();
  });
  addEventListener("paste", (e) => {
    if (e.target.closest("input, textarea")) return;
    const files = [...e.clipboardData.files];
    const text = e.clipboardData.getData("text/plain");
    if (files.length > 0) attempt(() => openFiles(new Map(files.map((f) => [f.name, f]))))();
    else if (text.trim() !== "") attempt(() => openFiles(new Map([["貼り付けた文章.md", new File([text], "貼り付けた文章.md")]])))();
  });
  // A file opened from Finder or Explorer, when mdv is installed.
  window.launchQueue?.setConsumer(({ files }) => {
    if (files?.length > 0) attempt(() => openFile(files[0], "replace"))();
  });
}

// ── Following the file ──

const STOPPED = "mdv が止まっています（保存しても更新されません）";
const watch = async () => {
  const { source, path, stamp } = view;
  if (source && stamp !== null) {
    try {
      const now = await source.stamp(path);
      if (document.getElementById("state").textContent === STOPPED) mdv.say("");
      // An empty stamp is a file being replaced: wait for the new one.
      if (now !== "" && now !== view.stamp && source === view.source && path === view.path) await show(source, path, { go: "keep", y: scrollY });
    } catch (error) {
      if (mdv.served && !(error instanceof Missing)) mdv.say(STOPPED);
    }
  }
  setTimeout(watch, document.hidden ? 5000 : 700);
};

attempt(() => route(history.state?.y ?? 0))();
watch();
if (!mdv.served) navigator.serviceWorker?.register("sw.js");
