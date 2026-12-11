// web/paths.js: what is a path, and where it is. Run by `node --test spec/`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { absolute, placesOf, readPath, roomyFolder, under } from "../web/paths.js";

const opens = {
  "/Users/me/a.md": "/Users/me/a.md",
  "  ~/docs/a.md\n": "~/docs/a.md",
  "./a.md": "./a.md",
  "../b/設計 1.md": "../b/設計 1.md",
  "docs/a.md": "docs/a.md",
  "README.md": "README.md",
  "/Users/me/my\\ docs/a\\(1\\).md": "/Users/me/my docs/a(1).md",
  "'/Users/me/my docs/a.md'": "/Users/me/my docs/a.md",
  "`docs/a.md`": "docs/a.md",
  "docs/a.md:12": "docs/a.md",
  "/x/a.ts:12:3": "/x/a.ts",
  "docs/a.md:12-20": "docs/a.md",
  "file:///Users/me/%E8%A8%AD%E8%A8%88.md": "/Users/me/設計.md",
  "file:///C:/Users/me/a.md": "C:/Users/me/a.md",
  "C:\\Users\\me\\a.md": "C:/Users/me/a.md",
  "/Users/me/docs": "/Users/me/docs",
  "~": "~",
};
test("a path is known in every way it is copied", () => {
  for (const [text, path] of Object.entries(opens)) {
    const read = readPath(text);
    assert.equal(read?.path, path, text);
    assert.ok(read.sure, text);
  }
});

test("a document is not taken for a path", () => {
  for (const text of ["# 見出し\n\n本文", "README.md を見て", "// comment", "https://example.com/a.md", "ふつうの文章", "a/b"]) assert.ok(!readPath(text)?.sure, text);
  assert.equal(readPath("   "), null);
});

test("a heading goes with the path", () => {
  assert.deepEqual(readPath("docs/a.md#最後"), { path: "docs/a.md", hash: "#%E6%9C%80%E5%BE%8C", sure: true });
  assert.equal(readPath("a.md#%E6%9C%80").hash, "#%E6%9C%80");
  assert.equal(readPath("a.md#100%").hash, "#100%25");
  assert.equal(readPath("/x/C#/note.txt").path, "/x/C#/note.txt");
});

test("the home directory has one name", () => {
  for (const path of ["/Users/me/w/a.md", "/home/me/w/a.md", "C:/Users/me/w/a.md", "~/w/a.md", "~/w/../w/./a.md", "~//w/a.md"]) assert.equal(absolute(path), "~/w/a.md", path);
  assert.equal(absolute("/Users/Shared/a.md"), "/Users/Shared/a.md");
  assert.equal(absolute("/tmp/a.md"), "/tmp/a.md");
  assert.equal(absolute("docs/a.md"), null);
  assert.equal(absolute("~me/a.md"), null);
});

test("a folder holds what is under it and not what begins like it", () => {
  assert.equal(under("~/w", "~/w/a/b.md"), "a/b.md");
  assert.equal(under("~/w", "~/w"), "");
  assert.equal(under("~/w", "~/work/a.md"), null);
  assert.equal(under("~/w/a", "~/w"), null);
  assert.equal(under("~/ガ", "~/ガ/a.md".normalize("NFD")), "a.md");
});

test("a name may be at several places of a path", () => {
  assert.deepEqual(placesOf("~/docs/b/docs/a.md", "docs"), [{ base: "~/docs", rest: "b/docs/a.md" }, { base: "~/docs/b/docs", rest: "a.md" }]);
  assert.deepEqual(placesOf("~/docs/a.md", "none"), []);
});

test("the folder to choose is one a browser allows", () => {
  assert.equal(roomyFolder("~/w/x/y/a.md"), "~/w");
  assert.equal(roomyFolder("~/Documents/x/a.md"), "~/Documents/x");
  assert.equal(roomyFolder("/tmp/a.md"), "/tmp");
});
