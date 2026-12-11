# mdv

A Markdown viewer that is one web page: **https://o6lvl4.github.io/mdv/**

There is nothing to install and no server behind it. The parser is written in
[Almide](https://github.com/almide/almide) and runs in the browser as 200 KB of WebAssembly, so a
document never leaves the machine. The interface is in Japanese.

## Opening a document

Drop a file or a folder on the page, choose one, or paste its path. Pasted text is read as a document.

| | Chrome, Edge | Safari, Firefox |
| --- | --- | --- |
| A file, a folder, pasted text | yes | yes |
| Links and images between the files of a folder | yes | yes |
| The page follows a save | yes | no: open the file again |
| What was opened before, in a list | yes | no |
| Installed as an app: its own window, and `.md` opens by double click | yes | no |
| Without a network, after the first visit | yes | yes |

A file that is opened alone cannot show the images beside it: a browser gives a page only what the
reader has chosen. Open its folder once, and later its files open inside it.

### By its path

Paste a path anywhere on the page, or press `/` or ⌘K for a field. It may be written the way it was
copied: `~/docs/a.md`, `/Users/me/docs/a.md:12`, `docs/a.md#heading`, `file:///…`, in quotes, or with
a terminal's `\ `. A relative path starts at the opened folder, then at the document that is shown.

A page cannot read a path it was not given. The first time, it asks for a folder that holds the path;
choose a high one, such as `~/workspace`, and every path under it opens from then on. A browser does
not tell a page where a folder is, so the page asks once before it takes a folder it knows only by name.
Chrome and Edge keep this between visits; Safari and Firefox until the page is closed.

Any web server can serve `dist/` (`make build`) in place of the address above.

## The command

`mdv` puts the same page in front of the files of a repository, without choosing them first.

```bash
mdv README.md            # open a file
mdv docs                 # browse a directory
mdv README.md --no-open  # serve without opening the browser
mdv README.md --html     # print the rendered body and exit
```

Its page opens any path of the machine, with nothing to allow first. Ctrl-C ends it. It needs Almide 0.71 or later, on macOS or Linux:

```bash
make install   # ~/.local/bin/mdv and ~/.local/share/mdv
```

`MDV_WEB` names another directory for the page.

## What it renders

| Kind | What |
| --- | --- |
| Text | emphasis, strikethrough, sub and superscript, `:emoji:`, color chips for `` `#0969DA` ``, hard breaks |
| Links | inline, reference, bare URLs and email addresses, relative paths, GitHub's heading anchors |
| Blocks | tables, nested and task lists, quotes, alerts (`> [!NOTE]`), footnotes, front matter, `<details>` |
| Code | colors for 70 languages plus HCL and Almide, and a copy button |
| Math | `$…$`, `$$…$$`, `` $`…`$ `` and ```` ```math ````, by KaTeX |
| Figures | ```` ```mermaid ````, ```` ```geojson ````, ```` ```topojson ```` (shapes without a map behind them), ```` ```stl ```` (drag to turn) |
| HTML | the tags and attributes a README uses (`core/src/tag.almd`); any other tag is shown as text |

It departs from CommonMark and GitHub in a few places, most of them for Japanese text:

| Source | CommonMark / GitHub | mdv |
| --- | --- | --- |
| `**「強調」**は` | the `**` stay on the page | bold |
| a line break between two Japanese characters | a space | nothing |
| `1~3、5~10` | struck through | text |
| `約$10〜$23`, `${name}-${env}` | may become math | text |

Not there: `@name`, `#123` and commit links, which GitHub does not make in files either.

## The gear

The gear at the top right (or the `,` key) opens the settings beside the document, so the document
itself is the preview. They apply to every document.

| Setting | What |
| --- | --- |
| Theme | five light and five dark ones. The pointer on a card shows it on the whole page before it is chosen |
| Light or dark | fixed, or the system's, with a theme of one's own choice for each |
| Own themes | copied from any theme and changed color by color. mdv names the colors that are hard to read on the background and can correct them |
| Fonts | five made for code with Japanese in them come with mdv: UDEV Gothic (3:5 and 1:2), PlemolJP, Moralerspace, HackGen. In Chrome, any font of this Mac |
| Ligatures | in code blocks that name a language |
| Text and page | size, line height, spacing, width, where the table of contents stands, striped tables, wrapped code |
| CSS | anything else |

Every change can be taken back with the arrow at the top of the panel. The sun or moon next to the gear
switches between light and dark.

## What a document can do

- It cannot run a script: text is escaped, the HTML it may use is a fixed list, URLs are limited to
  http, https, mailto and relative ones, and the Content-Security-Policy allows only mdv's own code.
- It cannot send anything: the policy allows requests only to the place mdv itself came from, and a
  relative address in a document is never asked there.
- An image at an `https:` address is fetched from its place, which tells that place it was read.
- The parser has no permission to read, write or connect; the compiler checks that (`core/almide.toml`).

Settings, and which files were opened, are kept in the browser. The command keeps the settings in
`~/.config/mdv/settings.json`, and gives its page the following:

- The root is the repository the file belongs to, or its directory outside one. A URL cannot leave
  it through `..`, and a symbolic link is not followed, even one that stays inside.
- A path the reader gives may have another root. Such a request needs a key that is made anew for
  each run and told only to the page the command opens.
- A hidden file or directory is closed, except for the Markdown and images in it.
- The server listens on `127.0.0.1` and answers only to that name and `localhost`.

## Layout

| Where | Holds |
| --- | --- |
| `core/` | Markdown to HTML: blocks, inline text, the HTML a document may use |
| `web/` | the page |
| `web/sources.js` | where files come from: a folder, a file, a drop, the command |
| `web/paths.js` | what is a path, and where a folder is |
| `web/app.js`, `web/document.js`, `web/figures.js` | moving between documents, and finishing one |
| `web/settings.js`, `web/panel.js`, `web/themes.css`, `web/fonts.css` | the settings, the panel, the themes, the fonts |
| `web/vendor/` | Mermaid 12.4.1, KaTeX 0.16.47 (MIT), highlight.js 11.12.0 (BSD-3-Clause), the fonts (SIL OFL 1.1), and their licenses |
| `src/` | the command |
| `tools/` | `pack.sh` builds `dist/`, `publish.sh` puts it on the `gh-pages` branch, `emoji.mjs` writes the emoji table, `contrast.mjs` checks that every color of every theme can be read |

`make test` runs the type checks, the tests, and `spec/server.sh` against a running command. It needs Node 22 or later.
`spec/browser/` has the page read real files in Chrome, Firefox and WebKit:

```bash
cd spec/browser && npm install && npx playwright-core install firefox webkit && node browser.mjs
```
