# Design rules

Rules for designing applications. Every tool in this repo follows them, and so should anything else built for me.
Tokens live in [`tokens.css`](tokens.css); reference implementations are linked per rule.

## 1. Dropdowns

- **Always build a custom dropdown.** Never ship the browser's native `<select>` look. Style it from the tokens: borderless button, 8px radius, medium-weight (500) label, a borderless floating list (soft shadow only, no outline) with 4px inner padding, the active row in solid `--selected` (black) with `--selected-text`, and a check mark on the chosen option. Keyboard must work: ↑/↓, Home/End, Enter/Space to pick, Esc to close, click outside to close.
- **Give the chevron room.** The space between the chevron and the right edge must be at least the label's left padding (14px right vs 12px left in the reference). Never let a chevron hug the edge.

Reference: `.dd` in [`ascii/index.html`](ascii/index.html), modeled on `TimeRangeDropdown` in the CSI Rockets Control Center UI.

## 2. Container spacing

- **One spacing value between containers.** The gap between neighbouring containers (panels, bars, cards) and the inset from a container's edge to the containers inside it are the same number: `--gap` in `tokens.css` (10px). No mixing 8, 10 and 12 on one screen.
- **Set it once, use the token.** Layout gaps and container padding reference `var(--gap)`, never a hard-coded value, so the whole page changes together.

Reference: `.app`, `.rail`, `.stage`, `.drop`, `.sheet` in [`ascii/index.html`](ascii/index.html).
