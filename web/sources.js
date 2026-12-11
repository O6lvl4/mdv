// Where the files are. Every source answers the same three questions about a
// path under its root: open(path), stamp(path) and image(path).
//   open   { text, stamp } for a file, { dirs, files, stamp } for a folder
//   stamp  changes when the path does; null when this source cannot know
//   image  a URL for <img>, or null

const MARKDOWN = /\.(md|markdown|mdown|mkd)$/i;

export class Missing extends Error {}

const decode = (part) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

/// The path a link in the file `from` leads to, null when it leaves the root.
export const resolve = (from, link) => {
  const parts = link.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const part of link.split("/").map(decode)) {
    if (part === "" || part === ".") continue;
    if (part !== "..") parts.push(part);
    else if (parts.pop() === undefined) return null;
  }
  return parts.join("/");
};

export const encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");
export const extension = (path) => /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? "";
export const isMarkdown = (path) => MARKDOWN.test(path);
const isImage = (path) => ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"].includes(extension(path));

const listing = (dirs, files) => {
  const shown = (names) => names.filter((n) => !n.startsWith(".")).sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
  return { dirs: shown(dirs), files: shown(files.filter(isMarkdown)) };
};
const fileStamp = (file) => `${file.lastModified} ${file.size}`;
const readFile = async (file) => ({ text: await file.text(), stamp: fileStamp(file) });

// An object URL holds its file in memory until it is given back, which is when
// a later turn of the page has taken its place.
let lent = [];
let lendingTo = 0;
const lend = (file) => {
  const url = URL.createObjectURL(file);
  lent.push({ url, turn: lendingTo });
  return url;
};
export const lendTo = (turn) => { lendingTo = turn; };
export const giveBackBefore = (turn) => {
  for (const { url, turn: t } of lent) if (t < turn) URL.revokeObjectURL(url);
  lent = lent.filter((l) => l.turn >= turn);
};

// The command tells its key to the page it opens, in the address; a later page
// of the same command finds it here.
const KEY = "mdv.key";
export const takeKey = () => {
  const query = new URLSearchParams(location.search);
  const key = query.get("key");
  if (key === null) return;
  localStorage.setItem(KEY, key);
  query.delete("key");
  history.replaceState(history.state, "", `?at=${encodePath(query.get("at") ?? "")}${location.hash}`);
};

const ask = async (what, fields = {}) => {
  const query = new URLSearchParams(fields);
  const response = await fetch(`-/${what}${query.size === 0 ? "" : `?${query}`}`, { cache: "no-store" });
  if (!response.ok) throw new Missing(await response.text());
  return response;
};

/// The files of the mdv that serves this page. `id` is the root, "" for the
/// one the command was given.
export class ServerSource {
  constructor(root = "") {
    Object.assign(this, { id: root, name: root === "" ? "ルート" : root.split("/").at(-1) || "/" });
    this.fields = root === "" ? {} : { root, key: localStorage.getItem(KEY) ?? "" };
  }

  /// The source and the path in it of any path of this machine.
  static async find(path) {
    const { root, at } = await (await ask("find", { path, key: localStorage.getItem(KEY) ?? "" })).json();
    return { source: new ServerSource(root), at: at.split("/").map(decode).join("/") };
  }

  async open(path) {
    const stamp = await this.stamp(path);
    if (!isMarkdown(path)) {
      try {
        return { ...(await (await ask(`list/${encodePath(path)}`, this.fields)).json()), stamp };
      } catch (error) {
        if (!(error instanceof Missing)) throw error;
      }
    }
    return { text: await (await ask(`file/${encodePath(path)}`, this.fields)).text(), stamp };
  }

  async stamp(path) {
    return (await ask(`stamp/${encodePath(path)}`, this.fields)).text();
  }

  async image(path) {
    return isImage(path) ? `-/file/${encodePath(path)}${this.id === "" ? "" : `?${new URLSearchParams(this.fields)}`}` : null;
  }
}

/// A folder the reader has opened, read as it is now each time. `base` is
/// where it is, when the reader has told.
export class FolderSource {
  constructor(handle, id, base) {
    Object.assign(this, { handle, id, base, name: handle.name });
  }

  async #find(path) {
    const parts = path.split("/").filter((p) => p !== "");
    const last = parts.pop();
    try {
      let dir = this.handle;
      for (const part of parts) dir = await dir.getDirectoryHandle(part);
      if (last === undefined) return dir;
      return await dir.getFileHandle(last).catch((error) => {
        if (error.name !== "TypeMismatchError") throw error;
        return dir.getDirectoryHandle(last);
      });
    } catch (error) {
      if (["NotFoundError", "TypeMismatchError", "TypeError"].includes(error.name)) throw new Missing(`${path} がありません`);
      throw error;
    }
  }

  async #list(dir) {
    const [dirs, files] = [[], []];
    for await (const [name, entry] of dir.entries()) (entry.kind === "directory" ? dirs : files).push(name);
    return listing(dirs, files);
  }

  async open(path) {
    const found = await this.#find(path);
    if (found.kind === "file") return readFile(await found.getFile());
    const list = await this.#list(found);
    return { ...list, stamp: JSON.stringify(list) };
  }

  async stamp(path) {
    const found = await this.#find(path);
    return found.kind === "file" ? fileStamp(await found.getFile()) : JSON.stringify(await this.#list(found));
  }

  async image(path) {
    const found = await this.#find(path);
    return found.kind === "file" && isImage(path) ? lend(await found.getFile()) : null;
  }
}

/// One file the reader has opened, without what is around it.
export class FileSource {
  alone = true;

  constructor(handle, id) {
    Object.assign(this, { handle, id, name: "" });
  }

  async #file(path) {
    if (path !== this.handle.name) throw new Missing(`${path} は開いていません`);
    return this.handle.getFile();
  }

  async open(path) {
    return readFile(await this.#file(path));
  }

  async stamp(path) {
    return fileStamp(await this.#file(path));
  }

  async image() {
    return null;
  }
}

/// Files handed over once, in a browser that gives no lasting access to them.
export class FilesSource {
  id = null;

  // `files` maps a path to a File. `alone` is true when they came without a folder.
  constructor(files, name, alone) {
    Object.assign(this, { files, name, alone });
  }

  async open(path) {
    const file = this.files.get(path);
    if (file) return { ...(await readFile(file)), stamp: null };
    const under = path === "" ? "" : `${path}/`;
    const inside = [...this.files.keys()].filter((p) => p.startsWith(under)).map((p) => p.slice(under.length).split("/"));
    if (inside.length === 0) throw new Missing(`${path} は開いていません`);
    const names = (deep) => [...new Set(inside.filter((p) => p.length > 1 === deep).map((p) => p[0]))];
    return { ...listing(names(true), names(false)), stamp: null };
  }

  async stamp() {
    return null;
  }

  async image(path) {
    const file = this.files.get(path);
    return file && isImage(path) ? lend(file) : null;
  }
}

/// The sample that comes with mdv.
export class SampleSource {
  id = "sample";
  name = "記法の見本";

  async open() {
    const response = await fetch("sample.md");
    return { text: await response.text(), stamp: null };
  }

  async stamp() {
    return null;
  }

  async image() {
    return null;
  }
}

// ── What was opened before ──
// A handle survives in IndexedDB; leave to use it may have to be asked again.

const KEEP = 12;

const store = async (mode, act) => {
  const db = await new Promise((done, fail) => {
    const request = indexedDB.open("mdv", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("opened", { keyPath: "id" });
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
  try {
    return await new Promise((done, fail) => {
      const request = act(db.transaction("opened", mode).objectStore("opened"));
      request.onsuccess = () => done(request.result);
      request.onerror = () => fail(request.error);
    });
  } finally {
    db.close();
  }
};

/// Newest first. Empty where the browser keeps nothing (a private window).
export const opened = async () => {
  try {
    return (await store("readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
};

export const forget = (id) => store("readwrite", (s) => s.delete(id));

/// Keeps a handle, and where it is if that is known. Answers its id, the same
/// one for the same file or folder.
export const remember = async (handle, base) => {
  const all = await opened();
  let known;
  for (const record of all) if (await record.handle.isSameEntry(handle)) known = record;
  const id = known?.id ?? crypto.randomUUID().slice(0, 8);
  try {
    await store("readwrite", (s) => s.put({ id, handle, name: handle.name, kind: handle.kind, at: Date.now(), base: base ?? known?.base }));
    for (const old of all.filter((r) => r.id !== id).slice(KEEP - 1)) await forget(old.id);
  } catch {
    // Not kept: the file is open all the same.
  }
  return id;
};

/// Whether a source has something at a path.
export const has = async (source, path) => {
  try {
    await source.open(path);
    return true;
  } catch (error) {
    if (error instanceof Missing) return false;
    throw error;
  }
};

/// The folder opened before that holds this file: { record, path }, or undefined.
export const folderOf = async (file) => {
  for (const record of (await opened()).filter((r) => r.kind === "directory")) {
    try {
      const parts = await record.handle.resolve(file);
      if (parts) return { record, path: parts.join("/") };
    } catch {
      // A folder that is gone holds nothing.
    }
  }
  return undefined;
};

/// Files of a drop, where the browser has no handles: whole folders, hidden ones left out.
export const readEntries = async (entries) => {
  const files = new Map();
  const walk = async (entry, at) => {
    const path = at === "" ? entry.name : `${at}/${entry.name}`;
    if (entry.isFile) {
      files.set(path, await new Promise((done, fail) => { entry.file(done, fail); }));
      return;
    }
    if (at !== "" && (entry.name.startsWith(".") || entry.name === "node_modules")) return;
    const reader = entry.createReader();
    for (;;) {
      const some = await new Promise((done, fail) => { reader.readEntries(done, fail); });
      if (some.length === 0) return;
      for (const child of some) await walk(child, path);
    }
  };
  for (const entry of entries) await walk(entry, "");
  return files;
};
