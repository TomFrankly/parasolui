# Block editor section

A plain writing surface: a title and the kit's `PageEditor` in one centered column (text up to
672px wide, room at the left for the blocks' drag handles), on the theme's background. It opens on
a short sample page (`sample.ts`: a paragraph, two headings, a to-do list with one checked, a
bulleted list, a quote and a callout) that asks the reader to type `/`. Everything works as in an
app: typing, the `/` menu, Markdown shortcuts, the format bar over a selection, drag handles and the
block menu, undo. Nothing is saved; a reload starts over. The copy is a placeholder.

- **Size.** Fills its box (`width: 100%; height: 100%`); made for 1120 × 480 and 348 × 420, and works
  from 320px wide. The text scrolls inside the box; the box never changes size.
- **Focus.** Mounting takes no focus and scrolls nothing (PageEditor never focuses on its own; there
  is no PageShell, whose `focusOnMount` would).
- **Keys.** Key events stop at the section's root, so the page never sees what's typed here.
- **Popups and tooltips.** The section sits in an embedded `DesktopShell` (no sidebar, the page's
  background), as the Database demo does. The shell draws the tooltips, and its menus are drawn in
  the shell's own layer: the block menu (Bits UI) stays inside the box and scrolls when it's
  taller. The editor's own floating menus (format bar, `/` menu, link field) are in the same layer
  but placed against the window, not the box (see Kit gaps).
- **Theme.** Kit tokens and classes only, so it follows whatever theme is on `<html>`.

Dev page: `http://localhost:5880/src/sections/editor/dev.html` (`?w=`, `?h=`, `?theme=` any kit
theme, `?below=1` to mount it under the fold).

## Cost

All JavaScript (gzip): about 434 KB on its own: `PageEditor` with ProseMirror and the kit parts
it uses, `title-flow`, and `DesktopShell`. Nearly all of it is shared with the Notes demo:
loaded after it, the section adds about 1 KB. The styles are the shared `kit.css`.

## Kit gaps

- **The editor's floating menus ignore the shell's edges.** The format bar, `/` menu and link
  field are drawn in the shell's layer with fixed positions, but kept inside the window only
  (`floating.ts`, `SlashMenu.svelte`), not inside the shell as its Bits UI menus are. In the 420px
  phone box a `/` on the last lines opens the menu below the box (over the page, not clipped), and
  the format bar can stick out a few pixels past the box's side. A box with `transform` or
  `contain` on it would clip them. They could collide with `[data-parasol-desktop-shell]` as the
  Bits UI menus do.
- **A page title without PageShell.** PageShell brings a bar, cover, icon picker and table of
  contents. The section only wants the title, so it repeats PageShell's title field (its styles
  are scoped) and wires `TitleFlow` itself. A small `PageTitle` part would do.
