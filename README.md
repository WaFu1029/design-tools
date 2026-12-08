# Design tools

Small in-browser design tools. Static HTML, no build step, hosted on GitHub Pages.

Live: https://wafu1029.github.io/design-tools/

| Tool | Path | What it does |
|---|---|---|
| PNG to ASCII | [`ascii/`](ascii/) | Image to ASCII or braille art, with copy formats (plain, code block, rich monospace) that paste intact. |
| Spec | [`spec/`](spec/) | The design rules list, rendered live from [DESIGN-RULES.md](DESIGN-RULES.md). Edit the markdown; the page and the index card follow. |
| Webby Catalogue | [`webby/`](webby/) | A library of websites worth learning from: add sites with tags, notes and screenshots; search, filter, export as Markdown or a JSON backup. Saved in the browser. |

Design rules every tool follows: [DESIGN-RULES.md](DESIGN-RULES.md).

## Adding a tool

1. Make a folder: `my-tool/index.html` (self-contained HTML).
2. Add a card to the root `index.html` and a row to this table.
3. Push to `main`. Pages redeploys in about a minute.
