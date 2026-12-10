# Desktop shell section

The landing page's live example of the kit's app shell. A switcher at the top of the box
(SegmentedControl: **Flush**, **Floating**, **Inset**, **Islands**, the kit's names from
`LOOK_LEVELS.layout`) changes the layout of a small, real shell under it:

- `DesktopShell fill="parent" embedded`, so nothing is kept in localStorage and the page keeps its
  own `<main>`.
- A `Sidebar` ("Studio"): Inbox and My tasks, then a Projects section with a hue dot and an open
  count per project. Drag its edge to resize it (160 to 280px); its button collapses it to the icon
  rail, where each row's label is its tooltip.
- The main area: a `ListHeader` and a `ListPane` of the picked view's tasks (arrow keys, the
  selection follows), with a button that hides and shows the details.
- A `DockPane` at the end with the selected task: `PageHeader`, `DetailFields` (Status as a
  `StatusBadge`, Project, Owner, Due) and a short note. Resizable, and it shuts by itself when the
  shell is too narrow for it (`collapse`).

Switching looks is a clean cut: only margins, corners and fills inside the shell change, never the
box's size.

## Size

Fills its box: up to 1120 × 560 on the page, 440 tall on a phone. Below 600px wide the sidebar
starts as a rail and the details pane is shut, so a phone shows the rail and the list; the rail's
button still opens the full sidebar.

Dev harness: `dev.html` (`?theme=dark`, or any kit theme's id), at
`/src/sections/shell/dev.html` on the site's dev server.

## Cost

About 17 KB of source (5 KB gzipped) of its own: the component, the sample data and the scoped
layout CSS. Everything else is `@parasolui/ui/desktop` parts the hero demos already load
(DesktopShell, Sidebar, ListPane, DockPane, DetailFields, PageHeader, StatusBadge,
SegmentedControl) and the kit's Button and icons. No editor, no data views.

## Kit gaps

- **The shell's layout can't be scoped to one shell.** `look.css` keys every layout rule on
  `<html>` (`:root[data-parasol-layout=…]`), and `applyLook(look, root)` writes the attribute on
  any element, but the CSS only reads it on the root. So a page can't show one shell in Islands
  beside another in Flush. Here, `shell-look.css` repeats the layout rules (Floating, Inset and
  Islands, the default soft shadow and the hairline edge) keyed on this section's frame
  (`.lp-shell-look[data-look]`) instead; `<html>` is never touched. Tones, backdrops, panels, grain
  and the Lit and Rim edges aren't copied. The fix in the kit: also match the attribute on an
  ancestor of the shell (`[data-parasol-layout='islands'] .parasol-desktop-shell`), with the
  `--parasol-pane-gap` and `--parasol-pane-radius` tokens set on that element.
- The copy of the Islands seam draws each corner's edge from 1px inside the curve rather than the
  kit's half-pixel stops, to keep to the tokens (rule 59).
