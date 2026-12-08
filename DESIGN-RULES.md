# Design rules

## 1. Dropdowns

- **Always build a custom dropdown.** Never ship the browser's native `<select>` look. Style it from the tokens: borderless button, 8px radius, medium-weight (500) label, a borderless floating list (soft shadow only, no outline) with 4px inner padding, the active row in solid `--selected` (black) with `--selected-text`, and a check mark on the chosen option. Keyboard must work: ↑/↓, Home/End, Enter/Space to pick, Esc to close, click outside to close.
- **Give the chevron room.** The space between the chevron and the right edge must be at least the label's left padding (14px right vs 12px left in the reference). Never let a chevron hug the edge.

Reference: `.dd` in [`ascii/index.html`](ascii/index.html), modeled on `TimeRangeDropdown` in the CSI Rockets Control Center UI.

## 2. Container spacing

- **One spacing value between containers.** The gap between neighbouring containers (panels, bars, cards) and the inset from a container's edge to the containers inside it are the same number: `--gap` in `tokens.css` (10px). No mixing 8, 10 and 12 on one screen.
- **Set it once, use the token.** Layout gaps and container padding reference `var(--gap)`, never a hard-coded value, so the whole page changes together.

Reference: `.app`, `.rail`, `.stage`, `.drop`, `.sheet` in [`ascii/index.html`](ascii/index.html).

## 3. No eyebrows

- **Never put an eyebrow above a heading.** No small label, kicker, overline or category tag sitting above a title, whatever its styling (uppercase, tracked, monospace, coloured, tiny). The heading is the first thing in its section.
- **Move the information or cut it.** If the label carries real meaning (a count, a status, a section number), set it beside the heading or in the text below it. If it only decorates, delete it.

Reference: rule cards on [`spec/index.html`](spec/index.html) put "Rule 1" after the title, never above it.
