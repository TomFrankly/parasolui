# Icon cell

The kit's `IconPicker` (`@parasolui/ui/icon-picker`), open in place: no popover, no button to
open it. Its rail of sources (Recent once something is picked, Lucide, Tabler, Iconify, Emoji, Upload), search,
Color and Remove all work. Above it, a folder row ("Reading list") wears the icon on a tile of the
icon's color, as the Notes demo's folders do, so a pick or a color change shows at once.

## Size

- Natural: 384 × 480 (the picker's 24rem by 26rem, as the Notes demo opens it, plus the 60px
  folder row).
- Width: 320 at least. Under 22rem the picker's Remove turns into an icon button with a tooltip.
- Height: 360 at least; the grid takes what's left and scrolls.
- It fills its container (`width: 100%; height: 100%`) with the kit's popover surface and no
  border or corner radius of its own: the cell draws those and clips. The Color menu is portaled
  to `<body>`, so the cell never clips it.

## Sources

The picker gets the kit's default sources through its own `sources` prop: Recent, Lucide (from the
site's copy of `@iconify-json/lucide`), Tabler, Iconify (search every set) and Emoji, then Upload.
The app-wide list (`setIconSources`) is never set here, so the demos keep theirs. Recent icons and the last source
picked are the kit's own, shared with every picker on the page (the Notes demo's too).

## Loading

| Part | Size | gzip |
| --- | --- | --- |
| `Section`/`Cell` JS | 2.6 kB | 1.4 kB |
| Its CSS | 0.7 kB | 0.3 kB |
| The kit's icon picker chunk (shared with the editor and data views cells) | 107.8 kB | 39.6 kB |
| Lucide's names and icons, loaded when the Lucide tab first shows | 679.8 kB | 103.3 kB |

The Lucide tab is the one shown first, so its data loads as soon as the cell mounts (the page
mounts the cell only when it nears the viewport). It is the same module the Notes demo imports,
so the page loads it once. Emoji come from the kit's own list and
the other tabs from Iconify's API (`api.iconify.design`), each the first time it shows, never with
the page:

| Tab | Loads | When |
| --- | --- | --- |
| Tabler | its list of names (about 27 kB), then the SVGs on screen in small batches | first shown |
| Iconify | one search (about 4 kB) and the SVGs it found | only once something is typed |
| Emoji | the kit's list (about 27 kB); the device's own font draws them | first shown |
| Upload | nothing: a file or pasted image stays in the page as a local object URL | never |

The SVGs themselves always come from Iconify's API, Lucide's included, as the kit's `Icon` draws
them. When the API fails (a rate limit, offline), the tab shows the kit's own message ("The icon
library answered 429.") with a Try again button, and the other tabs keep working.

## How it stays inside the cell

Its own Svelte root (`contain.ts`): keys typed in it never reach the page or the demos around it.
`autofocus={false}` keeps the search from taking the focus on mount, and mounting doesn't scroll
the page. Tooltips go through the kit's `shellTooltip`, drawn by a `ShellTooltipHost` for this cell.

## Kit gaps

- An icon drawn before its set's data arrives (the folder tile's `lucide:book-open`, the rail's
  icons) is fetched from Iconify's API even though Lucide is bundled; offline it stays blank.

## Working on it

`http://localhost:5880/src/sections/icons/dev.html` shows the cell alone. `?w=320&h=440` sets its
size; `?theme=dark` (or `nordDark`, `sepia`, …) pins a theme.
