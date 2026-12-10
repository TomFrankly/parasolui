# Command bar section

The kit's `CommandPalette`, open in the middle of its box over a drawn notes app, on a real
`ActionRegistry` (`commands.svelte.ts`) with sample notes and folders (`data.ts`).

- Groups: Notes (Search Notes, New Note, Open Note…, Move to…, Delete Note), Folders (New Folder,
  Go to Folder…, Rename Folder), Writing (Focus, Hemingway and Paper Mode, which toggle and rename
  themselves), View (Collapse Sidebar, Show Headings, which the drawn app follows), App (the kit's
  Set theme…, Settings). Shortcuts are shown and work while focus is inside the box; colored tiles
  come from the demos' `paletteHue`.
- Pages: Search Notes (searches the notes' text), Open Note… (with a preview pane when the palette
  is 40rem or wider), Move to…, Go to Folder…, Set theme… (the kit's gallery on the site's one theme
  state, so a pick restyles the whole page, as the hero demos' pickers do).
- A command does nothing destructive: a line under the palette says what it did, and the palette
  stays open.
- Three states. **Idle**: a drawn copy of the palette's first screen (`Face.svelte`), because the
  kit's palette, once open, takes focus, traps Tab and answers Escape anywhere on the page. A press
  on the copy (on a row: that row's page or command), or Enter / an arrow / a typed letter while it
  has focus, opens the real palette in the same place with the same look. **Open**: the real one,
  inside the box (`container`). A click elsewhere on the page puts the copy back; Escape, ⌘K or a
  click on the dimmed app closes it. **Closed**: the app alone with an "Open the command bar" button
  (⌘K while focus is inside the box).
- Mounting takes no focus and scrolls nothing. ⌘K and the shortcuts outside the box do nothing.

Natural size: any width from 320px to 1120px; 480px tall (420px on a phone). The palette is the
box's height less 3rem above and below, centered both ways, and keeps that height while its rows
change.

Cost: about 15 kB of JS (6 kB gzipped) and 5 kB of CSS (1 kB gzipped) of its own. Everything else it
uses (CommandPalette, bits-ui's dialog, the theme gallery's cards, ShellTooltipHost) is in chunks the
hero's demos load already.

Try it alone: `http://localhost:5880/src/sections/command/dev.html` (the box sits below the fold,
with a button above it, to check that nothing takes focus or scrolls).

## Kit gaps found

- **No way to show the palette open without a modal dialog.** Open, `CommandPalette` always focuses
  its field (an attachment plus `autofocus`), traps focus, closes on any press outside it and
  `preventDefault`s Escape anywhere on the page. A palette shown inline as an example (a landing
  page, the catalog) needs a mode that is open but not modal and doesn't take focus until used
  (say `modal={false}` / `autofocus={false}`). Here a drawn copy stands in until the first press.
- **No vertical placement.** With `container`, the palette sits at `min(20%, 10rem)` from the top
  and shrinks to its rows. This section centers it with a fixed height by restyling
  `.parasol-palette[data-contained]` from outside; a `placement="center"` (and a fixed height)
  would make that a prop.
- **Running a command always closes it.** A demo that wants to stay open has to reopen it from the
  command; the kit's `run` closes first and runs a frame later, so this works without a flash, but a
  `keepOpen` (or `closeOnRun={false}`) would say it directly.
- **Focus after a click outside is lost.** The palette's focus trap pulls focus back before the
  outside press closes it, so the control that was clicked ends up unfocused (the same in the hero
  demos). This section gives it its focus back (`leave()` in `Section.svelte`).
- **Backspace in an empty field doesn't go back from a page**; only Esc (and the back button) does.
