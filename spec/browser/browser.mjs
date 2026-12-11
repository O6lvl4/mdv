// The page in real browsers, over the files a reader would give it.
//   node browser.mjs [chrome | firefox | webkit | command]...
// "command" is the mdv command in front of the page. Chrome is the installed
// one; the others are Playwright's (npx playwright-core install firefox webkit).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, firefox, webkit } from "playwright-core";

const REPO = new URL("../../", import.meta.url).pathname;
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", wasm: "application/wasm", woff2: "font/woff2", webmanifest: "application/manifest+json", png: "image/png", svg: "image/svg+xml", md: "text/markdown" };
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const work = realpathSync(mkdtempSync(join(tmpdir(), "mdv-")));
const long = Array.from({ length: 60 }, (_, i) => `段落 ${i}。長い文書でも読んでいる場所がずれないことを確かめるための文章です。`).join("\n\n");
const A = `# 一つ目

[二つ目へ](sub/b.md#最後)、[外へ](../../etc/passwd)、[無い文書](none.md)、[よそ](https://example.com/)、[設定](conf.json)

![絵](img/dot.png) ![無い絵](img/none.png) ![外の絵](../out.png)

<script>window.ran = 1</script>

前 <img src="x" onerror="window.ran = 2"> [悪い](javascript:window.ran=3)

\`\`\`mermaid
flowchart LR
  A[始め] --> B[終わり]
\`\`\`

## 途中

${long}

## 終わり
`;
const folder = join(work, "文書");
const fresh = () => {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(join(folder, "sub"), { recursive: true });
  mkdirSync(join(folder, "img"));
  mkdirSync(join(folder, ".git"));
  writeFileSync(join(folder, "a.md"), A);
  writeFileSync(join(folder, "conf.json"), '{"a": 1}');
  writeFileSync(join(folder, ".git", "secret.md"), "# secret");
  writeFileSync(join(folder, "sub", "b.md"), `# 二つ目\n\n[戻る](../a.md)\n\n${long}\n\n## 最後\n\n終わり`);
  writeFileSync(join(folder, "img", "dot.png"), PIXEL);
};

// The site stands under a path, as on GitHub Pages, and tells what it is asked for.
const site = async () => {
  const asked = [];
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://x");
    asked.push(decodeURIComponent(pathname));
    try {
      const name = pathname.replace(/^\/mdv\//, "") || "index.html";
      response.writeHead(200, { "content-type": TYPES[name.split(".").at(-1)] ?? "application/octet-stream" }).end(readFileSync(join(REPO, "dist", name)));
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await new Promise((done) => { server.once("listening", done); });
  return { url: `http://127.0.0.1:${server.address().port}/mdv/`, asked, close: () => server.close() };
};

const watched = async (context) => {
  const errors = [];
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return { page, errors };
};

let passed = 0;
const check = async (name, act) => {
  try {
    await act();
  } catch (error) {
    error.message = `${name}: ${error.message}`;
    throw error;
  }
  passed += 1;
  console.log(`  ok ${name}`);
};

const title = (page, text) => page.locator("main h1", { hasText: text }).waitFor({ timeout: 8000 });
const text = (page) => page.locator("main").innerText();

const paste = (page, text) => page.evaluate((given) => {
  const data = new DataTransfer();
  data.setData("text/plain", given);
  // Firefox gives an event made by a script no clipboard of its own.
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(Object.defineProperty(new Event("paste", { bubbles: true, cancelable: true }), "clipboardData", { value: data }));
}, text);

/// What holds wherever the documents come from. The page shows a.md.
const reading = async (page, { live }) => {
  await check("a document cannot run a script", async () => {
    assert.equal(await page.evaluate(() => window.ran), undefined);
    assert.equal(await page.locator("main [href^=javascript]").count(), 0);
  });
  await check("an image beside the document is shown, one that is not there is named", async () => {
    await page.waitForFunction(() => document.querySelector('img[alt="絵"]')?.naturalWidth === 1);
    await page.waitForFunction(() => document.querySelectorAll("img.missing").length === 3);
  });
  await check("a diagram is drawn", () => page.locator("pre.mermaid svg").waitFor());
  await check("a link out of the root leads nowhere", async () => assert.equal(await page.getByText("外へ").getAttribute("href"), null));
  await check("another site opens in a window of its own", async () => assert.equal(await page.getByText("よそ").getAttribute("target"), "_blank"));
  await check("a link opens the other document at its heading", async () => {
    await page.getByText("二つ目へ").click();
    await title(page, "二つ目");
    assert.ok((await page.locator("#最後").boundingBox()).y < 900);
    assert.ok(await page.evaluate(() => scrollY > 500));
  });
  await check("back returns to the place that was read", async () => {
    await page.getByText("戻る").click();
    await title(page, "一つ目");
    await page.evaluate(() => scrollTo(0, 900));
    await page.waitForTimeout(250);
    await page.evaluate(() => document.querySelector('a[data-at="sub/b.md"]').click());
    await title(page, "二つ目");
    await page.goBack();
    await title(page, "一つ目");
    await page.waitForFunction(() => Math.abs(scrollY - 900) < 4);
  });
  await check("the table of contents leads to a heading", async () => {
    await page.locator("#toc a", { hasText: "終わり" }).click();
    await page.waitForFunction(() => document.getElementById("終わり").getBoundingClientRect().top < innerHeight);
  });
  await check("a file that is no Markdown is shown as code", async () => {
    await page.evaluate(() => document.querySelector('a[data-at="conf.json"]').click());
    await page.locator("code.language-json .hljs-attr").waitFor();
    await page.goBack();
    await title(page, "一つ目");
  });
  await check("a missing document says so", async () => {
    await page.evaluate(() => document.querySelector('a[data-at="none.md"]').click());
    await title(page, "見つかりません");
    await page.goBack();
    await title(page, "一つ目");
  });
  await check("a folder lists its Markdown and hides what is hidden", async () => {
    await page.locator("#crumbs a[data-at='']").click();
    await page.locator(".files").waitFor();
    assert.deepEqual(await page.locator(".files li").allInnerTexts(), ["img/", "sub/", "a.md"]);
    await page.goBack();
    await title(page, "一つ目");
  });
  await check("a pasted path opens, from the root and from beside the document", async () => {
    await paste(page, "sub/b.md:12");
    await title(page, "二つ目");
    await paste(page, "../a.md#終わり");
    await title(page, "一つ目");
    assert.match(page.url(), /#%E7%B5%82%E3%82%8F%E3%82%8A$/);
    await page.goBack();
    await title(page, "二つ目");
    await page.goBack();
    await title(page, "一つ目");
  });
  if (!live) return;
  await check("a save is followed, and the place stays", async () => {
    await page.evaluate(() => scrollTo(0, 700));
    await page.waitForTimeout(250);
    appendFileSync(join(folder, "a.md"), "\n書き足した行\n");
    await page.getByText("書き足した行").waitFor({ state: "attached", timeout: 5000 });
    assert.equal(await page.evaluate(() => scrollY), 700);
    assert.equal(await page.locator("pre.mermaid svg").count(), 1);
  });
};

const reload = (page) => check("a reload stays in the document", async () => {
  await page.reload();
  await title(page, "一つ目");
});

const byPath = async (page, url) => {
  const isAsking = () => page.getByText("選んでもらったフォルダの中だけ").waitFor();
  await page.goto(url);
  await check("a path that was never allowed asks for its folder, and opens in it", async () => {
    await page.locator(".hero .path input").focus();
    await paste(page, "/Users/me/w/資料/x.md");
    await isAsking();
    assert.equal(await page.locator(".recent").count(), 1);
    await page.getByRole("button", { name: "フォルダを選ぶ" }).click();
    await title(page, "甲");
  });
  await check("the next path opens at once, however it is written", async () => {
    await paste(page, "~/w/資料/y.md:3");
    await title(page, "乙");
    await page.keyboard.press("/");
    await page.locator("#goto input").fill("'/Users/me/w/資料/x.md'");
    await page.keyboard.press("Enter");
    await title(page, "甲");
    assert.equal(await page.locator("#goto").isVisible(), false);
  });
  await check("a folder of the same name elsewhere is not mistaken for it", async () => {
    await paste(page, "/Users/me/other/資料/x.md");
    await isAsking();
    assert.equal(await page.locator(".recent").count(), 0);
  });
  await check("a path with nothing at it says so", async () => {
    await page.goto(url);
    await title(page, "Markdown を読む");
    await paste(page, "/Users/me/w/資料/none.md");
    await page.locator(".told", { hasText: "このパスはありません" }).waitFor();
  });
  await check("text that only begins like a document is still read", async () => {
    await paste(page, "README.md の使い方");
    await page.getByText("README.md の使い方").waitFor();
  });
};

// The pickers and the question for leave are windows of the browser, which a
// test cannot press. The private file system of the page has the same handles
// with leave already given, so it stands in for a folder that was allowed.
const keptAccess = async (page, url) => {
  await page.addInitScript((documents) => {
    const put = async () => {
      const top = await navigator.storage.getDirectory();
      const folder = await top.getDirectoryHandle("資料", { create: true });
      for (const [name, text] of documents) {
        const out = await (await folder.getFileHandle(name, { create: true })).createWritable();
        await out.write(text);
        await out.close();
      }
      return folder;
    };
    window.showDirectoryPicker = put;
    window.showOpenFilePicker = async () => [await (await put()).getFileHandle("x.md")];
  }, [["x.md", "# 甲\n\n[乙へ](y.md)"], ["y.md", "# 乙"]]);
  await page.goto(url);
  await check("a file alone leads to its folder, at the same document", async () => {
    await page.getByRole("button", { name: "ファイルを開く" }).click();
    await title(page, "甲");
    await page.getByText("フォルダを開いて全部読む").click();
    await page.locator("a[data-at='y.md']").click();
    await title(page, "乙");
  });
  await check("a reload stays in the document of an allowed folder", async () => {
    await page.reload();
    await title(page, "乙");
  });
  await check("a file of a folder opened before opens inside it", async () => {
    await page.goto(url);
    await page.getByRole("button", { name: "ファイルを開く" }).click();
    await title(page, "甲");
    await page.locator("a[data-at='y.md']").waitFor();
    assert.equal(await page.getByText("フォルダを開いて全部読む").count(), 0);
  });
  await byPath(page, url);
  await check("what was opened is on the start page, once each", async () => {
    await page.goto(url);
    await page.locator(".recent").waitFor();
    assert.deepEqual((await page.locator(".recent b").allInnerTexts()).sort(), ["a.md", "x.md", "文書/", "資料/"].sort());
    await page.locator(".recent .open", { hasText: "資料/" }).click();
    await page.locator(".files a", { hasText: "x.md" }).waitFor();
  });
};

const settings = async (page) => {
  await check("a theme and a font are kept over a reload", async () => {
    await page.locator("#gear").click();
    await page.locator(".card", { hasText: "セピア" }).click();
    await page.locator(".font", { hasText: "PlemolJP" }).click();
    await page.waitForTimeout(600);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "sepia");
    assert.match(await page.evaluate(() => getComputedStyle(document.body.querySelector("main") ?? document.body).getPropertyValue("--font")), /PlemolJP35/);
    await page.keyboard.press("Escape");
  });
};

// A drop of real files, as the system sends it.
const dropFiles = async (page, files) => {
  const cdp = await page.context().newCDPSession(page);
  const data = { items: [], files, dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) await cdp.send("Input.dispatchDragEvent", { type, x: 400, y: 300, data });
};

const chrome = async () => {
  const { url, asked, close } = await site();
  const context = await chromium.launchPersistentContext(join(work, "profile"), { channel: "chrome", headless: true, viewport: { width: 1400, height: 900 } });
  const { page, errors } = await watched(context);
  await page.goto(url);
  await check("the start page opens", () => title(page, "Markdown を読む"));
  await check("the sample shows every kind of figure", async () => {
    await page.getByText("使える記法の見本を見る").click();
    await title(page, "使える記法の見本");
    await page.waitForFunction(() => document.querySelectorAll("pre.mermaid svg").length === 2 && document.querySelector(".figure canvas") && document.querySelectorAll(".katex").length >= 2);
    assert.equal(await page.getByText("図にできませんでした").count(), 0);
  });
  // A page is in the care of the worker from the first load after it is ready.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.goto(url);
  await title(page, "Markdown を読む");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  asked.length = 0;

  await check("a dropped file opens alone and offers its folder", async () => {
    await dropFiles(page, [join(folder, "a.md")]);
    await title(page, "一つ目");
    await page.getByText("フォルダを開いて全部読む").waitFor();
    assert.equal(await page.locator("a[data-at='sub/b.md']").count(), 0);
  });
  await page.goto(url);
  await title(page, "Markdown を読む");
  await check("a dropped folder opens", async () => {
    await dropFiles(page, [folder]);
    await page.locator(".files").waitFor();
    await page.locator(".files a", { hasText: "a.md" }).click();
    await title(page, "一つ目");
  });
  await reading(page, { live: true });
  await check("the first whole path asks which folder it is, the next opens at once", async () => {
    await paste(page, join(folder, "sub/b.md"));
    await page.locator(".recent button", { hasText: "文書/" }).click();
    await title(page, "二つ目");
    await paste(page, `file://${encodeURI(join(folder, "a.md"))}`);
    await title(page, "一つ目");
  });
  await check("after a reload Chrome asks for the folder again, and the page says so", async () => {
    await page.reload();
    await title(page, "文書");
    await page.getByText("読む許可が要ります").waitFor();
    await paste(page, join(folder, "sub/b.md"));
    await page.getByText("読む許可が要ります").waitFor();
  });
  await keptAccess(page, url);
  await settings(page);
  await check("nothing of a document is asked of the site", async () => {
    const parts = new Set(readFileSync(join(REPO, "dist/sw.js"), "utf8").match(/"\.\/[^"]*"/g).map((s) => `/mdv/${JSON.parse(s).slice(2)}`));
    const foreign = asked.filter((p) => !parts.has(p) && !p.startsWith("/mdv/vendor/fonts/") && p !== "/mdv/sw.js" && p !== "/favicon.ico");
    assert.deepEqual(foreign, []);
  });
  await check("it opens without a network", async () => {
    close();
    await context.setOffline(true);
    await page.goto(`${url}?open=sample&at=sample.md`);
    await title(page, "使える記法の見本");
    await page.waitForFunction(() => document.querySelectorAll("pre.mermaid svg").length === 2);
    await context.setOffline(false);
  });
  assert.deepEqual(errors.filter((e) => !/favicon/.test(e)), []);
  await context.close();
};

// Browsers without lasting access to files: a folder comes by the file input.
const other = (browser) => async () => {
  const { url, close } = await site();
  const started = await browser.launch();
  const { page, errors } = await watched(await started.newContext({ viewport: { width: 1400, height: 900 } }));
  await page.goto(url);
  await title(page, "Markdown を読む");
  await check("a chosen folder opens", async () => {
    const asked = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "フォルダを開く" }).click();
    await (await asked).setFiles(folder);
    await page.locator(".files a", { hasText: "a.md" }).click();
    await title(page, "一つ目");
  });
  await reading(page, { live: false });
  await check("a whole path opens in the folder that is shown", async () => {
    await paste(page, join(folder, "sub/b.md"));
    await page.locator(".recent button", { hasText: "文書/" }).click();
    await title(page, "二つ目");
    await paste(page, join(folder, "a.md"));
    await title(page, "一つ目");
  });
  await page.goto(url);
  await check("a whole path asks for its folder, and opens in it", async () => {
    await title(page, "Markdown を読む");
    await paste(page, join(folder, "sub/b.md"));
    const asked = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "フォルダを選ぶ" }).click();
    await (await asked).setFiles(folder);
    await title(page, "二つ目");
  });
  await page.goto(url);
  await check("pasted text is read", async () => {
    await paste(page, "# 貼った\n\n本文");
    await title(page, "貼った");
  });
  await page.goto(url);
  await settings(page);
  assert.deepEqual(errors, []);
  await started.close();
  close();
};

const elsewhere = async (page, home) => {
  const away = join(work, "よそ の場所");
  mkdirSync(away);
  writeFileSync(join(away, "c.md"), "# 三つ目\n\n![絵](dot.png) [隣へ](d.md)");
  writeFileSync(join(away, "d.md"), "# 四つ目\n\n[戻る](c.md)");
  writeFileSync(join(away, "dot.png"), PIXEL);
  writeFileSync(join(home, "h.md"), "# 家");
  await check("the key does not stay in the address", () => assert.ok(!page.url().includes("key=")));
  await check("a whole path of another place opens, with its images and links", async () => {
    await paste(page, join(away, "c.md"));
    await title(page, "三つ目");
    await page.waitForFunction(() => document.querySelector('img[alt="絵"]')?.naturalWidth === 1);
    await page.getByText("隣へ").click();
    await title(page, "四つ目");
    await page.reload();
    await title(page, "四つ目");
    await page.goBack();
    await title(page, "三つ目");
    appendFileSync(join(away, "c.md"), "\n\nよその追記");
    await page.getByText("よその追記").waitFor({ timeout: 5000 });
  });
  await check("a path from the home directory opens from the field", async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await page.locator("#goto input").fill("~/none.md");
    await page.keyboard.press("Enter");
    await page.locator(".told", { hasText: "none.md がありません" }).waitFor();
    await page.locator("#goto input").fill("~/h.md");
    await page.keyboard.press("Enter");
    await title(page, "家");
  });
  await check("a path of the first root opens in it again", async () => {
    await paste(page, join(folder, "a.md"));
    await title(page, "一つ目");
    assert.ok(!page.url().includes("open="));
  });
};

const command = async () => {
  const home = join(work, "home");
  mkdirSync(home);
  const mdv = spawn(join(REPO, "bin/mdv"), [join(folder, "a.md"), "--no-open"], { env: { ...process.env, HOME: home, MDV_WEB: join(REPO, "dist") } });
  const url = await new Promise((done) => { mdv.stdout.once("data", (d) => done(String(d).split("\n")[0])); });
  const started = await chromium.launch({ channel: "chrome" });
  const { page, errors } = await watched(await started.newContext({ viewport: { width: 1400, height: 900 } }));
  await page.goto(url);
  await title(page, "一つ目");
  await reading(page, { live: true });
  await reload(page);
  await elsewhere(page, home);
  await settings(page);
  await check("the settings are in the file of the command", () => assert.equal(JSON.parse(readFileSync(join(home, ".config/mdv/settings.json"), "utf8")).light, "sepia"));
  await check("a stopped command is told", async () => {
    mdv.kill();
    await page.getByText("mdv が止まっています").waitFor({ timeout: 5000 });
  });
  assert.deepEqual(errors.filter((e) => !/ERR_CONNECTION_REFUSED|404/.test(e)), []);
  await started.close();
};

const all = { chrome, command, firefox: other(firefox), webkit: other(webkit) };
const wanted = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(all);
try {
  for (const name of wanted) {
    console.log(name);
    fresh();
    await all[name]();
  }
  console.log(`${passed} checks passed`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
