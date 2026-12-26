# Desktop shell section

The landing page's live example of the kit's app shell. A switcher at the top of the box
(SegmentedControl: **Flush**, **Floating**, **Inset**, **Islands**, the kit's names from
`LOOK_LEVELS.layout`) changes the layout of a small, real shell under it:

- `DesktopShell fill="parent" embedded`, so nothing is kept in localStorage and the page keeps its
  own `<main>`.
- A `Sidebar` ("Studio"): Inbox and My tasks, then a Projects section with a hue dot and a task
  count per project. A count is the number of tasks the view lists (`countOf` in `data.ts`), the
  same number its list header shows. Drag its edge to resize it (160 to 280px); its button collapses it to the icon
  rail, where each row's label is its tooltip. At its foot, the kit's Theme menu (`ThemeMenu` with
  a `SidebarItem` trigger, as the demo apps have it), with its Look page (presets, backdrop,
  panels, edges, grain).
- The main area: a `ListHeader` and a `ListPane` of the picked view's tasks (arrow keys, the
  selection follows), with a button that hides and shows the details.
- A `DockPane` at the end with the selected task: `PageHeader`, `DetailFields` (Status as a
  `StatusBadge`, Project, Owner, Due) and a short note. Resizable, and it shuts by itself when the
  shell is too narrow for it (`collapse`).

The example has its own theme and look (`scoped.svelte.ts`): the kit's `ThemeState` and
`LookState` with `apply` aimed at the example instead of `<html>`, kept in memory only. The theme
follows the page's until one is picked here, then goes on the section's box as the class the
kit's theme cards scope a theme with (`ui-lab-<id>`, or `light-mode`). The look goes on the
shell's frame with `applyLook`, which makes the frame a look root: this shell takes it, and the
page and its other shells keep theirs (`kit.css` imports `parasol-nested-looks.css` for that). A pick in the Theme menu changes only this example.

In a strip narrower than 19rem the switcher is a kit `Select` of the same four (a container query),
so it never reaches the page's Full screen button at the strip's end.

The switcher sets the look's layout with the sidebar and shadow the kit gives it: Floating and
Inset put the sidebar on the window, Islands is the kit's Islands preset; the rest of the look
stays. Switching looks is a clean cut: only margins, corners and fills inside the shell change,
never the box's size.

## Size

Fills its box: up to 1120 × 560 on the page, 440 tall on a phone. Below 600px wide the sidebar
starts as a rail and the details pane is shut, so a phone shows the rail and the list; the rail's
button still opens the full sidebar.

Dev harness: `dev.html` (`?theme=dark`, or any kit theme's id), at
`/src/sections/shell/dev.html` on the site's dev server.

## Cost

About 16 KB of source of its own: the component, the scoped theme and look, and the sample data.
It loads `@parasolui/ui/look` (for the look state and the Theme menu's Look page) and
`@parasolui/ui/theme-picker`, whose picker code loads only once the page is idle or the menu is
reached for. Everything else is
`@parasolui/ui/desktop` parts the hero demos already load (DesktopShell, Sidebar, ListPane, DockPane, DetailFields, PageHeader, StatusBadge,
SegmentedControl) and the kit's Button and icons. No editor, no data views.

## Kit gaps

- `createTheme` and `createLook` always paint `<html>` and always save under a key: there is no
  option to aim them at an element or keep them in memory, so `scoped.svelte.ts` subclasses them.
  A `root` option (an element) and a memory-only mode would let it use them as they come.
- A theme scoped to an element (`ui-lab-<id>`) doesn't reach Tailwind's `dark:` variants, which
  read `.dark` on an ancestor: a light example on a dark page still matches them. The kit's own
  parts mostly use tokens, so little shows.

Fixed: the layouts used to apply only from `<html>`, and the sidebar's slide moved the whole
card in card layouts (its edge crossed a docked pane); both are fixed in the kit.
