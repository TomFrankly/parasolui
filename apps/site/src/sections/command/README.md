# Command bar section

A drawn notes app (`Backdrop.svelte`) as a calm background, and one button in the middle, "Open
the command bar" with its keys, that opens the site's own command bar: the same one ⌘K (Ctrl+K
off a Mac) opens anywhere on the page.

The bar itself isn't in this folder; it belongs to the whole page:

- `page/site-actions.ts`: the site's commands on the kit's `ActionRegistry`. Home, Open demo… (the
  page's live examples that can fill the window, from `page/expand.ts`), Set theme… (the kit's
  gallery on the site's one theme state), Open docs and Open GitHub repo (read from the header's
  links). Add a command there.
- `page/CommandBar.svelte`: the kit's `CommandPalette` as an ordinary modal dialog over the window.
  Its theme gallery is wider than the default, four cards across.
- `page/command-bar.ts`: loads and mounts it on first use; main.ts's ⌘K listener and this section's
  button call it. Nothing of it is on the first paint's path.

The heading's ⌘K is two key caps in the HTML, and an inline script swaps them for Ctrl K on a
computer that isn't a Mac; screen readers read "Command K" or "Control K".

On a phone the button stays live (`data-section-controls`), so the section has no full-demo bar.

Natural size: any width from 320px to 1120px; 480px tall (420px on a phone).

Try it alone: `http://localhost:5880/src/sections/command/dev.html`.

## Kit gaps found

- **No way to widen a gallery page or set its columns.** The palette is 42.5rem wide and a
  `pageView: 'gallery'` page three cards across; the site's bar restyles
  `.parasol-palette:has([data-view='gallery'])` from outside to fit four. A `galleryColumns` (or a
  wider palette while a gallery page is open) would make that a prop.
- **No class or id on the palette.** CommandBar.svelte finds its palette as the page's one palette
  that isn't `container`ed; a `class` prop would say which.
