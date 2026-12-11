# Formula cell

The kit's real formula editor (`FormulaEditor` from `@parasolui/formula/editor`) in a bento cell.
A book's properties sit on top (Title, Pages, Price, Read, Finished), then four example formulas
(Condition, Math, Date, Text) that load into the editor with one click, then the editor itself:
property chips, highlighting, autocomplete with the function list, the signature hint, a live
preview with its type, errors as the kit shows them, and each function's docs (in a pane beside
the list when the editor is 600px wide or more; in a popover from Info or ⌘I when narrower).

## Size

- Natural: 720 × 400.
- Width: 320 to about 720. Under 24rem the property list drops its icons and the examples their
  label. At 320 the property list takes two lines, so give a narrow cell 420 or more.
- Height: 380 at least. The editor's list and docs pane take whatever height is left and scroll,
  so a tall cell (636 × 600 on the page) shows more of both; the still look-alike fills it too.
- It fills its container (`width: 100%; height: 100%`) with the kit's card surface and no border or
  corner radius of its own: the cell draws those and clips.

## Loading

`Section.svelte` → `Cell.svelte` is small and paints at once, with a still look-alike of the
editor (its field, preview, list and docs pane, in the same measures). On mount it imports
`Live.svelte`, the real editor, which replaces the look-alike in the same box with nothing moving.

Built sizes (Vite production build):

| Part | Size | gzip |
| --- | --- | --- |
| Static: `Section`/`Cell` JS | 7.1 kB | 3.2 kB |
| Static: its CSS | 4.3 kB | 1.0 kB |
| Lazy: `Live` chunk (editor, formula language) | 320.8 kB | 99.6 kB |
| Lazy: ProseMirror chunk (shared with the editor cell) | 210.7 kB | 65.6 kB |
| Lazy: the editor's CSS | 21.5 kB | 4.1 kB |

Kit pieces it shares with the other cells (Button, the tooltip host) aren't counted.

## How it stays inside the cell

- Its own Svelte root (`contain.ts`): keys typed in it never reach the page or the demos around
  it. Popups (the docs popover, tooltips) are portaled to `<body>`, so the cell never clips them;
  keys typed in those reach the page as any popup's do.
- Tooltips go through the kit's `shellTooltip`, drawn by a `ShellTooltipHost` for this cell.
- Mounting doesn't take focus or scroll the page (see below).

## Kit gaps

- `FormulaEditor` focuses its field when it mounts, with no prop to turn that off (it was made to
  open in a dialog). `Live.svelte` puts the focus back where it was right after mounting, marked
  `workaround:`.
- Its field's starting height is the CSS variable `--formula-input-min` (9em when `embedded`);
  this cell sets it to 4.6em so the list has room. It isn't documented as a public setting.
- The editor isn't used outside a dialog anywhere else in the repo (no catalog example); the
  `embedded` mode had no header and needed nothing else.

## Working on it

`http://localhost:5880/src/sections/formula/dev.html` shows the cell alone. `?w=320&h=420` sets
its size; `?theme=dark` (or `nordDark`, `sepia`, …) pins a theme.
