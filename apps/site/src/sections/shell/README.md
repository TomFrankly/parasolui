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

The look goes on the shell's own frame as the kit's look attributes (`data-parasol-look`,
`data-parasol-layout`, and for Floating and Inset `data-parasol-sidebar="window"` and
`data-parasol-pane-shadow="soft"`, what `applyLook` sets there), which makes the frame a look root:
this shell takes it, and the page and its other shells keep theirs. Floating and Inset are the kit's default look in that layout,
Islands is the kit's Islands preset. Switching looks is a clean cut: only margins, corners and
fills inside the shell change, never the box's size.

## Size

Fills its box: up to 1120 × 560 on the page, 440 tall on a phone. Below 600px wide the sidebar
starts as a rail and the details pane is shut, so a phone shows the rail and the list; the rail's
button still opens the full sidebar.

Dev harness: `dev.html` (`?theme=dark`, or any kit theme's id), at
`/src/sections/shell/dev.html` on the site's dev server.

## Cost

About 11 KB of source (4 KB gzipped) of its own: the component and the sample data. It writes the
look's attributes itself rather than load `@parasolui/ui/look`. Everything else is
`@parasolui/ui/desktop` parts the hero demos already load (DesktopShell, Sidebar, ListPane, DockPane, DetailFields, PageHeader, StatusBadge,
SegmentedControl) and the kit's Button and icons. No editor, no data views.

## Kit gaps

None open. The layouts used to apply only from `<html>`, and the sidebar's slide moved the whole
card in card layouts (its edge crossed a docked pane); both are fixed in the kit.
