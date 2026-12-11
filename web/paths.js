// A path as people copy it: from a terminal, an editor, Finder or a message.
// A folder opened in a browser tells its name but not where it is, so what is
// known of a place is only what the reader has confirmed (`base`).

const MARKDOWN_END = /\.(md|markdown|mdown|mkd)$/i;
const ROOTED = /^(\/(?!\/)|~(\/|$)|\.{1,2}\/|[a-z]:\/)/i;

const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const plain = (text) => {
  const path = /^(["'`])(.*)\1$/.exec(text)?.[2] ?? text;
  if (/^file:\/\//i.test(path)) return decode(path.replace(/^file:\/\/(localhost)?/i, "").replace(/^\/(?=[a-z]:)/i, ""));
  if (/^[a-z]:\\/i.test(path)) return path.replaceAll("\\", "/");
  // A terminal writes a space as "\ ".
  return path.replace(/\\(.)/g, "$1");
};

/// A path and what was attached to it: "a.md:12" is a.md, "a.md#見出し" goes to
/// the heading. `sure` tells whether the text can only be a path. Null for
/// what cannot be one.
export const readPath = (text) => {
  const given = text.trim();
  if (given === "" || given.length > 4096 || /[\r\n]/.test(given)) return null;
  const whole = plain(given).replace(/:\d+([:-]\d+)?$/, "");
  const [, path, hash] = /^(.*\.(?:md|markdown|mdown|mkd))#(.*)$/i.exec(whole) ?? [null, whole, ""];
  const isUrl = /^[a-z][a-z0-9+.-]+:/i.test(path);
  return { path, hash: hash ? `#${encodeURIComponent(decode(hash))}` : "", sure: ROOTED.test(path) || (!isUrl && !/\s/.test(path) && MARKDOWN_END.test(path)) };
};

/// One way of writing for each absolute path, with "~" for the home directory;
/// null for a relative path.
export const absolute = (path) => {
  const anchor = /^(\/|~(?=\/|$)|[a-z]:(?=\/))/i.exec(path)?.[1];
  if (!anchor) return null;
  const parts = [];
  for (const part of path.slice(anchor.length).split("/")) {
    if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
  }
  return [anchor === "/" ? "" : anchor, ...parts].join("/").replace(/^(\/Users|\/home|[a-z]:\/Users)\/(?!Shared(\/|$))[^/]+(?=\/|$)/i, "~");
};

// macOS may write the same Japanese name in two ways.
const isSame = (a, b) => a.normalize() === b?.normalize();

/// The rest of `path` under the folder at `base`, null when it is elsewhere.
export const under = (base, path) => {
  const [top, parts] = [base.split("/"), path.split("/")];
  return top.every((name, i) => isSame(name, parts[i])) ? parts.slice(top.length).join("/") : null;
};

/// Every place in `path` where a folder of this name could be: { base, rest }.
export const placesOf = (path, name) => {
  const parts = path.split("/");
  return parts.flatMap((part, i) => (isSame(part, name) ? [{ base: parts.slice(0, i + 1).join("/"), rest: parts.slice(i + 1).join("/") }] : []));
};

/// A folder worth opening for `path`: high, but none that a browser refuses.
export const roomyFolder = (path) => {
  const parts = path.split("/").slice(0, -1);
  return parts.slice(0, ["Desktop", "Documents", "Downloads"].includes(parts[1]) ? 3 : 2).join("/");
};
