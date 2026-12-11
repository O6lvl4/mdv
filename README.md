# mdv

A Markdown viewer written in [Almide](https://github.com/almide/almide). It serves a file on
`127.0.0.1`, opens the browser, and reloads the page when the file is saved.

```bash
mdv README.md            # open a file
mdv docs                 # browse a directory
mdv README.md --no-open  # serve without opening the browser
mdv README.md --html     # print the rendered body and exit
```

Ctrl-C ends it. The interface is in Japanese.

## Install

Requires Almide 0.71 or later and macOS (it opens the browser with `open`).

```bash
make install   # ~/.local/bin/mdv and ~/.local/share/mdv
```

`MDV_ASSETS` names another directory for the CSS and JavaScript.

## What it renders

Headings with GitHub's anchors, tables, nested and task lists, quotes and alerts, fenced code with
colors, Mermaid diagrams, links, images, front matter, and a table of contents. Light and dark
follow the system. Everything is local: a page works with no network.

It departs from CommonMark in two places, both for Japanese text:

| Source | CommonMark | mdv |
| --- | --- | --- |
| `**「強調」**は` | the `**` stay on the page | bold |
| a line break between two Japanese characters | a space | nothing |

Not supported: footnotes, reference links, and HTML other than a short list of tags without
attributes (`src/inline.almd`, `TAGS`). Any other tag is shown as text.

## What a page can reach

- The root is the repository the file belongs to, or its directory outside one. A URL cannot leave
  it through `..`, and a symbolic link is not followed, even one that stays inside.
- A hidden file or directory is closed, except for the Markdown in it.
- The server listens on `127.0.0.1` and answers only to that name and `localhost`.
- A document cannot run a script: text is escaped, URLs are limited to http, https, mailto and
  relative ones, and the Content-Security-Policy allows only mdv's own JavaScript.
- An image at an `https:` address is fetched from there.

## Layout

| File | Holds |
| --- | --- |
| `src/ast.almd` | the parsed document |
| `src/block.almd`, `src/inline.almd`, `src/chars.almd` | the parser |
| `src/render.almd`, `src/page.almd` | HTML |
| `src/place.almd` | paths, URLs and what may be opened |
| `src/server.almd`, `src/main.almd` | requests and the command line |
| `assets/` | CSS, the page's JavaScript, and Mermaid 12.4.1 (MIT) and highlight.js 11.12.0 (BSD-3-Clause) in `vendor/` |

`make test` runs the type check and the tests.
