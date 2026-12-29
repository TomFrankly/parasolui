# Design rules

The kit's standing design decisions. Follow them in every change. Many began in a browser
extension built on the kit (its popup, content editor and reader); those name the extension's own
code, which isn't part of this repo. A path or command marked as the extension's is there, not
here.
Review checks a change against this list, and `parasol-check` enforces the ones a script can
catch: `npm run check:design` runs it in this repo, and [checking-a-repo.md](checking-a-repo.md)
says how to run it in yours. `parasol-check rules` lists which rules have a lint.

Add a rule whenever a design preference is settled. Use the rule's title, then **Why** and **Do
instead**, and the date. Keep rules short. If a rule has exceptions, list them under the rule.

## 1. No dashed borders

Never use dashed (or dotted) borders or outlines: not on cards, drop zones, placeholders or
focus states. *(2026-10-04)*

**Why:** they look unfinished.

**Do instead:**

- **Placeholder, read-only or "missing" blocks:** use the same card as the enhanced editor's
  missing/removed autofill blocks (`.autofill-missing` in `EnhancedBlockEditor.svelte`):
  - `border: 1px solid var(--parasol-tone-edge)`
  - `border-radius: 0.5rem`
  - `background: var(--parasol-tone-sunken)`
  - `color: var(--muted-foreground)`
  - dark mode: `#242424` background, `#3a3a3a` border
- **Drop zones and empty states:** a solid border or a filled background, with an accent
  border or background change on hover or drag-over.
- **Selection or emphasis:** a fill or tint, not a line (rule 6).

**Enforced by:** `parasol-check` (`no-dashed-borders`). It flags `dashed`/`dotted` borders in
the source it reads.

## 2. Text colors come from text roles

Use the shadcn/Tailwind-style text roles (`text-foreground`, `text-muted-foreground`,
`text-subtle-foreground`, …), never a raw gray or hex value. Every role keeps its minimum
contrast (AA or better) on every surface in both themes. *(2026-10-06)*

**Why:** from review: "Shadcn and tailwind tokens are the gold standard." Raw grays drifted into
sub-AA text and light/dark pairs that didn't match.

**Do instead:** pick the role from [design-tokens.md](design-tokens.md). Quieter text means the
next role down, not opacity.

**Enforced by:** `npm run check:design`:
- `parasol-check` flags `text-parasol-gray-*` (`text-roles`) and hard-coded text colors
  (`hardcoded-text-color`: `color: #…`, `text-[#…]`); no file may have more than the repo's
  baseline (`parasol-check-baseline.json`) allows.
- The theme check's `floors` (`packages/tokens/build/theme/checks.json`) checks contrast per
  role, per surface, per theme.

## 3. Data item cards follow the same rules

Every data item card in the content editor gets the same behavior, whatever its type.
*(2026-10-06, from X Thread cards in candidate 13)*

**Why:** X cards were found missing Convert to Blocks and not collapsing, while other cards
had both.

**Do instead:**

- **Collapse:** a card taller than 252px collapses to 240px behind a fade, with an Expand /
  Collapse button in its action bar. Images are exempt; they size themselves.
  (`cardCollapses` in `card-rules.ts`)
- **Copy and convert:** a card that copies as several blocks (Copy blocks) also offers
  Convert to Blocks on its grip. Exception: Gmail's Email Body, whose layout tables convert
  badly (#1153).

**Enforced by:** review. Nothing in this repo checks it.

## 4. Every UI change works at every popup scale

Menus, overlays and sizes inside the popup must land in the same place at every popup UI scale.
*(2026-10-07)*

**Why:** from review: "make sure any UI changes or new UI work is checked against all pop-up scaling
values." The @ and / menus opened over the line being typed at 125%, because they were placed
from screen coordinates inside the scaled card.

**Do instead:** convert screen coordinates to layout pixels before positioning anything inside
the popup (`fixedFrameOf` / `toFixedFrame` for fixed menus, `layoutLength` for other
lengths).

**Enforced by:** review. Nothing in this repo checks it.


## 5. Every Dev Tool has an icon

Every tool in the Dev Tools panel shows an icon in the sidebar and the Dev menu, and the icon
is one the extension ships. *(2026-10-09, Editor modes in candidate 20)*

**Why:** from review: "Editor Modes doesn't have an icon, and this is a recurring pattern for new dev
tools." Its icon name was set, but `lucide:toggle-right` wasn't in the icon bundle, and the popup
never fetches icons, so it rendered as an empty gap.

**Do instead:**

- Register a new tool in `devToolRegistry.ts` (one entry feeds the
  panel sidebar and the Dev menu). `icon` is required and typed `AppIconName`.
- Pick a Lucide icon that fits. If it isn't in `app-icons.json` yet, add it
  there (copy its body from Iconify's `lucide` set) — the same goes for any `lucide:` icon
  anywhere in the app.

**Enforced by:** review. Nothing in this repo checks it: the Dev Tools panel isn't part of the
kit.

## 6. No border lines for selected or regular UI

Show selected, active and hover states with a fill or tint (`--parasol-tint-hover`,
`--parasol-tint-active`, the `--parasol-tab-*` tokens), not an outline or border line. *(2026-10-11)*
The tints are 7% (hover) and 13% (selected, pressed, open) of the text color in every theme
but High Contrast, which uses solid surfaces and an outline. *(2026-10-24: hover was 5%, too
faint, after menus moved off the 10% that read as selected; selected stays about twice the hover.)*
High Contrast's hover is an outline, not a fill (2026-10-24: "outlines is the right move for a high
contrast theme"): a 1px solid `--foreground` inset edge (`outline-offset: -1px`, so no layout shift and
no clipping) on a hovered button, link, tab, option, row or menu item, and on the row the pointer or
arrow keys are on (`[data-highlighted]` for menu items; `[data-highlight]` for an `aria-selected`
row that only follows the highlight, which `optionProps` sets). The fill stays the old near-page
solid (#131313 on #0a0a0a, #f0f0f0 on white), so every 14:1 and 18:1 text floor holds on it. A
selected item keeps its stronger 2px `--foreground-strong` edge (selected plus hovered stays 2px),
and a focused control its 3px ring. One rule in `packages/tokens/build/css.ts`
(`HIGH_CONTRAST_HOVER`), not per component.
An outline is drawn on the control's own box and follows its `border-radius`, so a control that gets one
has even padding on all sides (a section header's toggle: 4px 6px, not a label with a flush edge) and a
radius from the row family (`--parasol-radius-6`), never square corners. `aria-current` is a *where am I*
marker for a screen reader: only a control (button, link, tab, row, menu item) gets the 2px edge for it,
never plain text such as the page name at the end of a breadcrumb *(2026-10-24: the "Appearance"
breadcrumb and the folder headers had a hard square box)*.

**Why:** the UI is moving away from border lines; the minimal shadcn look uses fills.

**Do instead:**

- **Selected tabs, rows and toggles:** a tint fill, with the label still meeting contrast.
- **Keyboard focus:** focus rings are separate and come in a later pass; don't use them for
  regular selection.
- **The row under the mouse and the row the arrow keys are on** are one highlight with one
  fill, not a gray hover plus a blue keyboard row (the options list, 2026-10-16).
- **The popup frame:** the border belongs to the popup card, not the injected iframe.
- **Hover never overrides selected.** Under the pointer, the selected or active row, tab or item
  keeps its fill and text color; hover styles only the rows that are not selected. Write
  the hover as `:hover:not([data-active])` (or `:not([data-selected])`, `:not(.on)`,
  `:not([aria-current])`), the way SegmentedControl does, never as a bare `:hover` that a later
  selected rule has to win against. *(2026-10-22, test-app review: hovering the active sidebar
  item dropped it to the 5% tint.)* Selected is the fill (`--parasol-tint-active`, stronger than the
  hover tint) and never a font weight (rule 56), so it still reads when the pointer sits on it.
  `parasol-check` flags a `:hover` background rule beside a selected rule that lacks the
  `:not(selected)` guard (`hover-over-selected`).

- **A control's edge stays put under the pointer.** Hover never turns a border or outline to the
  text color (`--foreground`, `--muted-foreground`, `currentColor`): next to a hairline that reads
  as a heavy box. Hover is the fill; a text field's hover edge is its own token (`--input-hover`).
  *(2026-12-11: the landing page's secondary buttons went near-black on hover.)*
- **A hover fill only where there is a pointer.** A rule that paints on `:hover` sits inside
  `@media (hover: hover)` (Tailwind's `hover:` already does), so on a touch screen a tap or a
  drag across a list doesn't leave a row lit. A hover that reveals something (a row's ⋯, a
  folded table of contents) stays outside it: there, a tap's hover is how a finger shows it.
  *(2026-12-19: on a phone, a row stayed lit after a drag.)*

**Enforced by:** `parasol-check` (`hover-over-selected`) for hover over a selected row, and
`hover-text-edge` for a hover edge in the text color; the rest, the hover media query included, is
review.

## 7. A setting that can wrap to two lines is a dropdown

A segmented control (a row of choices) must fit on one line at its menu's width, with room to
spare. If its options could wrap to a second line, make it a dropdown instead. *(2026-10-14,
the reader's Display menu in candidate 28)*

**Why:** from review: "The Tint setting can go to two lines. I think we should have a standing rule
that if any setting can go to two lines, it should be a drop down menu instead."

**Do instead:**

- **Few, short options:** segments, one line. *(For a setting, superseded by rule 83: a setting is
  always a dropdown; segments are for switching views in place.)*
- **More or longer options:** a dropdown. Judge by option count and label length, not by
  whether it happens to fit today; leave slack for a wider font or a renamed label.
- **Reader Display menu:** in the extension, `segmentsFit()` in `src/pages/reader/reader-look.ts` decides, and <!-- ref-ok: the extension's code -->
  `LookControls` renders the rest as `FontMenu` with `search={false}`.

## 8. Text fields are monochrome

Text inputs and textareas have no accent (blue) color and no gray fill: their fill is a step above
the surface, never a darker well. *(2026-10-15, from the
"Search options…" field and the New Workflow dialog; reference: Vercel's sign-in fields)*

**Why:** a blue focus color on text fields looks loud; the goal is the plain, neutral
look of Vercel's login form.

**Do instead:**

- **At rest:** a fill a step above the surface it sits on, `--color-parasol-field-bg`, and a
  subtle neutral border, `--input`. Light themes lift toward white (a field on a tinted panel
  reads raised; on white it stays white); dark themes lay a 4% wash of the text color, so the
  field lifts on any panel, menu or page. *(2026-12-13: fields read as places to type, as in
  Claude, Plane and Linear; it replaces "no fill".)*
- **Hover:** a slightly stronger neutral border, `--input-hover`.
- **Focus:** a neutral border, `--input-focus`, plus a soft halo around the field in the
  theme's field ring: `box-shadow: 0 0 0 var(--parasol-focus-ring-field-width) var(--parasol-focus-field-ring)`
  (`focus-visible:ring-(length:--parasol-focus-ring-field-width) ring-input-ring` in kit classes).
- **The theme defines the halo** *(2026-11-24: focus rings are defined by the
  theme)*: `focus.field-ring` in each `semantic/color.<theme>.json` (CSS `--parasol-focus-field-ring`;
  `--input-ring` is its older name). By default it is the soft neutral wash of the ink it always
  was; a monochrome theme (Yin, Yang) states a gray one in its seed. Never hard-wire the halo's
  color or its 3 px in a component.
- Use TextInput or the kit Input / Textarea, which already do this (the `--parasol-input-*` tokens
  in `packages/ui/styles/kit.css`). A hand-rolled field reads the same `--input*` tokens. The colors are
  the `--color-parasol-input-*` tokens in `packages/tokens/tokens` (run `npm run tokens:build`); change them there, never in a component.
- **Exception:** borderless inline searches (the destination picker's Raycast-style row, the
  launcher, the reader's font search) stay borderless, with no halo.
- **Search fields are lighter** *(2026-11-22: "a subtle border instead of a different
  background colour"; reference: Notion's and Todoist's searches)*: SearchField, ListSearch and a
  menu's or picker's search have no fill and a `--border-subtle` line, `--input-hover` on hover,
  and on focus the line alone turns to `--input-focus` at 2px (an inset shadow adds the
  second pixel), with no halo, no fill change and no accent color.
- Buttons, checkboxes, tabs and other controls keep the one focus ring (rule 24,
  `--parasol-focus-ring-color`).

## 9. A clear button shows only when there's something to clear

A field's clear (×) button appears only once the field has text, never on hover of an empty
field. *(2026-10-15, the icon picker's filter)*

**Why:** from review: "it doesn't make sense to show the X button that clears the filter text on
hover until there is filter text."

Every search field has this ×, and Escape does the same thing from the keyboard. *(2026-11-14,
an app's Iconify search had neither.)*

**Do instead:**

- Use ListSearch or SearchField (`@parasolui/ui/desktop`); both render the × only while they hold text
  and clear on Escape. A field built by hand follows rule 76.
- The × clears only the typed text. A combobox's × clears both the query and the picked value.

**Enforced by:** `parasol-check` (`search-clear`, which warns and never fails a run). A search field
that really has no × (a find bar whose Escape closes it, say) takes a `clear-ok: <reason>` comment.

## 10. A menu's scrollbar sits at its edge, clear of the rows

In any scrolling list of rows (menus, submenus, dropdowns, pickers), the scrollbar sits at the
menu's edge, and the menu's side inset is the gap between it and the row highlight. The thumb
never touches a highlighted row, and never sits inside the rows' padding. *(2026-10-15, the
Display menus' font lists in candidate 28; edge placement 2026-10-24, the chat model menu)*

**Why:** from review: "the active state of these items still touches the scroll bar ... this keeps
coming up as an issue ... I do not want those edges to touch the scroll bar." Then, on the
model menu with its scrollbar moved to the edge: "I like the scroll bar gap on its right side
... we should formalize that ... across all dropdowns." A thumb inside the list's padding
looks pushed in from the edge (the ⋯ menu before this rule).

**Do instead:**

- **Menus and the lists in them:** the extension's `src/styles/twglobal.css` gives every <!-- ref-ok: the extension's code -->
  `[data-parasol-menu]` scroller (and any scroller inside one) a 12px scrollbar whose 6px thumb sits inside a 3px
  transparent border. A scrollbar is drawn outside its scroller's padding, so:
  - **A surface that scrolls as a whole** (kit Select, DropdownMenu, submenus): nothing to do;
    the surface's side inset already sits between the thumb and the rows.
  - **A list that scrolls inside a surface with fixed parts** (search, header, footer: kit
    Combobox, the app's context menu, the Reader font menu): the list is `menuScrollClass`
    (it carries the side inset), the surface adds `menuSplitSurfaceClass` after
    `menuSurfaceClass` (drops its own), and each fixed part is `menuPartClass`. Never put the
    scroller inside the surface's padding.
- **Don't scroll a section inside a menu** (a fixed-height list among other rows). Make it a
  submenu instead, which scrolls as a whole with the menu's padding around it.
- **A new scrolling list outside a menu:** give the scroller inline-end padding, or the same
  inset thumb, so the highlight stops short of the thumb.
- **Why not auto-hide the scrollbar:** an overlay scrollbar that only shows while scrolling
  (macOS's default) hides that the list scrolls, and Chrome can't do it without script. A
  reserved, inset gutter is the common practice for menus (macOS and Windows menus, Radix and
  shadcn lists): the rows never move and never meet the thumb.

## 11. Sparkles means AI; autofill is the wand

Autofill, "From the page" and anything the extension fills in from the page uses the magic wand
(`lucide:wand-2`). The sparkles icon (`lucide:sparkles`) is used only for AI. *(2026-10-15,
the launcher's "From the page" chip)*

**Why:** from review: "The Sparkles icon is universally recognized as AI, so that's the only reason
we'll ever use it."

**Do instead:** `lucide:wand-2` for autofill, suggestions from page data and "From the page";
`lucide:sparkles` only where an AI model does the work.

## 12. Animate the room, never the content

Motion changes `transform` / `translate` / `scale`, `opacity` and `clip-path`. It doesn't transition
`width`, `height`, `padding`, `margin`, `left` / `top` / `right` / `bottom` or `grid-template-*`,
and never uses Svelte's `slide`. Set the final layout once; when other content has to move, FLIP
it (measure, change the layout, animate `translate` from the old place to none). A drawer, list or
panel that opens inside a popup is laid out once at its full height and revealed with a clip plus
transforms on what it pushes. *(2026-10-16, the options list, design gallery direction 2 "Tidy in
place"; generalized 2026-10-22 from height to all layout properties)*

**The exception: a window column.** A column of the window that opens, closes or changes width (the
Sidebar, a DockPane) may ease the room it takes, so the panes beside it reflow while it moves, as
macOS and Notion do. Three things make it safe:

- what's inside the column is laid out at its final width, and uncovered or clipped away with
  `clip-path`, so its own text never rewraps;
- the panes beside it are meant to reflow: they would change width at the end anyway;
- it's in the window, not a popup or anything that sizes itself to its content.

The same holds for a part positioned out of the page's flow, whose size changes lay out only itself
(the toast stack's height). Each one says so in a `layout-ok: <reason>` comment. Anything inside a
popup, a menu, a dialog or a block of text keeps the rule. *(2026-12-15: sliding the page over an
open side pane looked broken; the panes now give way.)*

**Kit parts** (`@parasolui/ui`, listed in `packages/ui/COMPONENTS.md`):

- `reveal` (`transition:reveal`, a drop-in for `slide`, `axis: 'x'` for width) for things that
  mount and unmount;
- `disclose` / `discloseAttach` for an element whose size changes with state;
- `slidePill` for a switcher's selected pill (ToggleGroup, Tabs and the desktop SegmentedControl
  share it; on by default since 2026-10-24);
- `menuMotionClass` (menu.variants.ts, the `.parasol-pop` transitions in `packages/ui/styles/motion.css`, which
  turn around mid-way when closed while opening) for every kit menu and popover, and `leaveMenu`
  (`@parasolui/ui/motion`) for a menu that unmounts instead of closing (the app context menu);
- `swapLayout` (`@parasolui/ui/motion`) for a layout that switches arrangement (one column to
  two): a view transition, so the browser animates snapshots and nothing is laid out per frame;
- the `flip.ts` helpers (`playFlip`, `revealFromTop`, …) for anything else.
- `travelDuration` (`@parasolui/ui/motion`) for a move whose distance varies (rule 61).
Durations and curves are `--parasol-duration-reveal`, `--parasol-ease-in` and `--parasol-ease-out`.
Bars grow with `scaleX`, not `width`. Corners of a pill or card never stretch: slide a pill of the
final size and crossfade a ghost of the old one.


**Why:** a layout animation lays the whole popup out every frame, resizes the iframe step by step
and shifts every row below; the audit (`design/options-list-audit/`) measured 8 height steps, 2
to 6 iframe resizes and frames where the card was cut off at the frame's edge.

**Enforced by:** `parasol-check` (`layout-transition`) flags layout properties in a `transition`,
`transition: all` / `transition-all` / a shorthand with no property (they animate layout too),
and any `slide` import. A window column or an out-of-flow part skips it with a `layout-ok: <reason>`
comment on the transition or the three lines above.

**In the popup:**

- A property's data picker opens in the extension's shared shell, `properties/PropertyDrawer.svelte`, <!-- ref-ok: the extension's code -->
  which does all of this; don't wrap a picker in a `slide` transition. Its popover presentation
  (a dev switch there) floats over the list and doesn't resize the iframe at all.
- Use the property drawer's motion (`drawerIn` / `drawerOut` in
  `drawer-motion.ts`) or the same pattern: snapshot,
  lay out, clip-reveal, slide the movers back with transforms (layout px, via
  `layoutLength`).
- Grow the iframe once before the motion when the card must grow (`growFrameBy`),
  and let it shrink once after a close.
- Keep the content's final height while it loads (skeleton rows), and skip the motion for
  reduced motion and the Disable animations setting.

**Loading in a titled pane** (a detail pane, a dialog with a title). *(2026-10-22)*

- The pane keeps its bar and its place; it never collapses to a spinner.
- What you already know shows at once: what the list row had (a name, a number, tags, a
  thumbnail) fills the title and hero straight away.
- The body's skeleton (the layout it will have) appears only after about 120ms, so a quick step
  doesn't flash.
- The last body stays, dimmed, until the new one arrives, when stepping through items.
- Never "Loading…" as the title. `DetailPanel`'s `loading` does the title and `aria-busy`.

## 13. Scrollbars have no track

A scrollbar shows only its thin thumb, never a track (the gray strip behind it), in cards,
panels, lists and the page itself. *(2026-10-16, the formula docs' playground)*

**Why:** from review: "My design preference is that the scroll bar track is hidden. At least in
cards or in subcomponents." The docs' panels showed Chrome's classic scrollbar with a track.

**Do instead:**

- **Nothing, usually.** The kit's `scrollbars.css` gives every scroller the app scrollbar, one
  size everywhere (tokens `size.scrollbar.*`): an 8px thumb (`--parasol-scrollbar-thumb`) set 3px in
  from the scroller's edge (`--parasol-scrollbar-inset`), in a 14px gutter (`--parasol-scrollbar-gutter`)
  that takes the pointer, on a transparent track; the thumb widens by 2px under the pointer. A
  thumb is the same distance from its edge in every pane, menu and dialog, never flush against
  one and never floating away from it. Firefox gets the same trackless look, thin. Under a finger
  the system draws its own over the page, and the gutter is 0.
  *(2026-11-22, from Notion: the thumbs were too thin, and some touched their pane's edge
  while others sat away from it.)*
- **Don't set `scrollbar-width` or `scrollbar-color` on a scroller.** In Chrome either one
  switches the `::-webkit-scrollbar` rules off and draws the classic scrollbar, track and all.
  To hide a scrollbar completely, `scrollbar-width: none` is fine.
- **Put the scroller at the pane's edge,** not inside a padded box, so the inset is the only gap
  between the thumb and the edge. Pad the content, not the scroller's parent. Pair a list with
  `scrollbar-gutter: stable` so rows don't shift when the thumb appears (rule 10 still holds).
  `parasol-scroll-inset` used to opt a scroller into the gutter; every scroller has it now and the
  class does nothing more.
- **A desktop tool** (`desktop-tools/`) or any other app on `@parasolui/ui`: import
  `@parasolui/ui/styles/scrollbars.css` after kit.css (`parasol.css` does, so `apps/starter` has it). It carries the same scrollbar; `--parasol-scrollbar-gutter` lines other chrome up with a
  scroller's rows.
- **A scroller at a pane's divider** (a data view beside its open page): the whole 14px gutter is
  the scrollbar's to grab, and the kit's dividers lean their grab zone off it. *(2026-11-22: the list's scrollbar sat under the resize cursor.)*
- **Outside the app** (the formula docs, other static pages): copy twglobal's scrollbar block
  rather than writing a new one.
- **Exception:** the extension reader's page scrollbar at the window edge <!-- ref-ok: the extension's code -->
  (`src/pages/reader/reader.css`) is the browser's full-size one, in the reader's colors.

**Enforced by:** `parasol-check` (`no-scrollbar-track`). It flags `scrollbar-width: thin` and
`scrollbar-color`, except in a file the repo's `parasol-check.json` allows (here, the kit's
scrollbars.css, which holds the Firefox fallback).
parasol-check's `unstyled-scrollbar` flags every scroller (`overflow: auto | scroll`, `overflow-y-auto`)
in a repo where nothing styles `::-webkit-scrollbar` or links scrollbars.css / parasol.css, so the
browser's classic scrollbar, track and all, can't slip in. *(2026-11-11, a design site.)*

## 14. Rows with trailing actions reserve the trailing slot

When some rows of a list show a trailing mark (a check for chosen) or a trailing action (Open,
↵), every row reserves the same fixed-width column at its end, and the actions sit just left
of it. A mark that appears or disappears never moves the actions, so Open sits at the same x on
every row. *(2026-10-16, the options list, "Tidy in place" polish)*

**Why:** with the check only on chosen rows, Open sat 1rem further right on rows without one
and jumped as the highlight moved between chosen and unchosen rows.

**Do instead:** render the slot on every row (`.row-check-slot` in `OptionsList.svelte`, width
1rem, `aria-hidden`) and put the mark inside it only when it applies. Put actions in a tail
before the slot, in a fixed order.

**In the kit:** ListRow reserves its `mark` (a favorite's star, an unread dot) and `trailing`
slots on every row, so a star appearing never moves the title or the meta. *(2026-10-22, test-app
review.)* A list or drawer's EmptyState is left-aligned from the top (ListPane and the sidebar
drawer set it), not centered in the middle of the column. *(a3b5e8c15 overrode the centered default
in the Highlights list.)*

## 15. Submenus open on hover and close on a click outside

A submenu (a menu row with ›) opens on hover (after a short delay), click, → or Enter. Resting
the pointer on another row of the same menu closes it (or opens that row's submenu); passing
over other rows on the way into it does not. Leaving the menus for the page never closes it. A
click outside every menu closes them all and does nothing else; the next click interacts. A
click on another row of the menu closes the submenu and runs that row. Escape closes the
submenu, then the menu; ← closes it. *(2026-10-16, launcher round 5: the flow ⋯ › Flow type
submenu; hover opening 2026-11-19, from an app's bulk-row menu: hovering over a submenu row should open
the submenu.)*

**Why:** from review: "It should require a click outside of the sub drop down to dismiss it, and that
click should not interact with anything else. … And simply hovering away from the parent
shouldn't automatically dismiss." Later, having to click every submenu open felt slow: the
pointer is already on the row.

**Do instead:** build submenus with the kit `DropdownMenu.Sub` / `SubTrigger` / `SubContent`
(or a `sub-menu` row in the app ContextMenu). The kit keeps the pattern
(`packages/ui/src/components/dropdown-menu/submenu.ts`): Bits UI opens on hover, the Sub turns
down Bits UI's own hover and focus closes, the SubTrigger closes it after `SUBMENU_GRACE_MS` on
another row, and the SubContent lays a scrim under the menus that takes the dismissing click.
Don't hand-roll a flyout.

On a phone (below 720px) a menu is a sheet from the bottom of the screen and a submenu is a page
over it, opened by a tap or click, never by hover, with Back on its head. The kit does this for
every DropdownMenu, ContextMenu, Select, Combobox and Popover, and for the data views' choice and
date editors. Only what must stay beside its anchor opts out (`sheet={false}` on `Popover.Content`):
a card shown on hover, help beside a field being typed in.

## 16. Shortcuts are one chip per key

Every keyboard shortcut the app shows is drawn as small rounded chips, one per key: ⌃ ⇧ P is
three chips, ⌥R is two. Menus, flow rows, the launcher's hints and footers, tooltips and
settings all draw it the same way. *(2026-10-16, launcher project: "We've got now three
different ways of showing them. I think the way we show them on the flow list as individual
chicklets would be best.")*

**Why:** the flow list showed separate chips, the ⋯ window menu plain glyphs, and the row and
Actions menus one gray chip for the whole combo.

**Do instead:**

- Render `packages/ui/src/ShortcutKeys.svelte`: `keys` takes a combo ("⌥R", "Alt+R",
  "⌃⌥D", "⌘↵") or the keys already split; `chord` takes an extension shortcut's key and draws
  ⌃ ⇧ + key on a Mac, Alt Shift + key elsewhere. The chip is the flow list's: 18px tall, 5px
  radius, 10.5px semibold, `--parasol-tint-hover` fill, `--muted-foreground` text.
- **Menus:** set `keyCap` (or `keyboardShortcut` for a chord) on a ContextMenu row, or `keys` on
  the kit `DropdownMenu.Shortcut`. The chips sit at the row's end.
- **Tooltips:** pass `keys` next to `text`; never write the shortcut into the text.
- **Launcher action rows:** `keys` on the LauncherAction, not `hint`.
- Don't hand-roll a `<kbd>` or style one locally. A surface that needs another fill (the
  tooltip's inverted surface) sets `--parasol-kbd-bg` / `--parasol-kbd-fg` on the component.

**On a touch screen** (`(hover: none) and (pointer: coarse)`) the chips hide by themselves, in menus,
toasts, tooltips, buttons and the command palette: there are no such keys to press. `always` on
ShortcutKeys keeps them where the keys are the subject (shortcut settings, the shortcut sheet, a page
explaining them). A tablet with a trackpad hovers, so it shows them.

**Enforced by:** `parasol-check` (`shortcut-keys`) flags a hand-made `<kbd>` outside
ShortcutKeys.svelte; `packages/ui/src/ShortcutKeys.test.ts` covers the splitting.

## 17. The popup never opens shorter than the flow list

Every screen in the popup opens at least as tall as the flow list. The card only ever changes
size to grow, as when the Content tab opens. *(2026-10-17, Inbox project: "nothing should ever
be shorter than that by default. The only reason the pop-up should ever change size is to
grow.")*

**Why:** the Drafts screen opened at its content's height, so going from the list to it made
the card jump shorter.

**Do instead:**

- A list-like screen (Settings, History, Drafts) calls `holdListHeight()` from
  `list-height.svelte.ts`. It holds the card at the list's measured
  height (360px minimum) and gives the height back on leaving.
- Its content scrolls inside that height; it doesn't size the card.
- A screen that sizes to its content (the flow editor on Properties, the bulk editor) takes
  `listHeightFloor()` as its `min-height` at auto height: it can grow past the list, never
  drop below it. A dragged height and the side panel take over as before.

## 18. Every dialog is fully keyboard-driven, the same way

Every dialog, confirm, alert and modal sheet opens with focus inside and works from the keyboard
alone, with one behavior everywhere. *(2026-10-17, launcher project: "I think there's a lot of
lack of keyboard control in a lot of our dialogues." The Drafts screen's "Discard 1 draft?" had
Cancel focused and no visible way to confirm from the keyboard.)*

**Why:** each dialog did its own thing: some confirmed on ⌘↵, some on nothing, one swallowed
Esc, and none showed its keys.

**Do instead:**

- **Focus opens inside**, on the safest useful control: the first field of a form, Cancel for a
  destructive action that can't be undone, else the primary button.
- **Esc** cancels and closes the top dialog only: never the popup, the launcher, a picker or a
  menu behind it.
- **↵** presses the primary when focus isn't in a multi-line field or on another button (↵ on a
  focused button presses that button). A destructive action that can be undone (an Undo toast,
  a restore from the archive) confirms on ↵ too.
- **⌘↵** (Ctrl+↵ off a Mac) presses the primary from anywhere in the dialog. A destructive
  action that can't be undone takes ⌘↵ only.
- **← / →** move between the footer's buttons; **Tab / ⇧Tab** cycle inside the dialog (focus is
  trapped); **Space / ↵** press the focused button.
- **Choosers** that list options (the DraftChooser) take ↑ ↓ to move and number keys to pick,
  with ↵ on the highlighted row; focus follows the highlight.
- **Buttons show their key** as chips (rule 16): Cancel `esc`, the primary `↵` or `⌘ ↵`. The
  footer stays on one row: the chips hide (Cancel's first) before a button wraps.
- **Focus goes back** to whatever opened the dialog when it closes, with the kit focus ring on
  the focused button (never clipped).
- Build the footer from the kit Dialog's parts and the behavior comes with them:
  `Dialog.Footer` with `Dialog.Cancel` and `Dialog.Action` (`destructive`, `undoable`).
  `confirm()` uses them; a danger confirm passes `undoable: true` when it can be
  undone. The keys live in `packages/ui/src/components/dialog/dialog-keys.ts`, run by
  `Dialog.Content` in both placements. A dialog body that keeps keys from the app's hotkeys uses
  `keepKeysInDialog`, never a blanket `stopPropagation` (that swallowed Esc in Save Flow).

**Enforced by:** `packages/ui/src/components/dialog/dialog-keys.test.ts`.

## 19. A toast's action works from the keyboard

An Undo toast can stand in for a confirm (Discard draft, Discard all), so its action must be
reachable without the mouse (Oct 18 2026):

- **⌘Z** (Ctrl+Z elsewhere) runs the newest toast's Undo, unless focus is in a text field, where
  it stays the field's own undo. The Undo button shows the key as chips (rule 16).
- **⌥T** (Alt+T) or **F8** moves focus to the newest toast's action; **Esc** there closes the
  toast and puts focus back where it was.
- The toast **never takes focus** on its own. Two live regions stay mounted (polite; assertive
  for errors), and what's read out names the action and its shortcut.
- Its timer **pauses** while it's hovered or focused, or the page is hidden. A toast with an
  action stays up **8 s at least**.
- Give a toast an action as `action: { label: 'Undo', onclick }` (`addToast`); the kit
  Toast (`@parasolui/ui/toast`; the extension reaches it through `ui/core/toast/app-toast.ts`) <!-- ref-ok: the extension's code -->
  does the rest.

**Enforced by:** `packages/ui/src/components/toast/toast.test.ts`.

## 20. Keyboard scrolling keeps the next item peeking

When the arrow keys move a selection through a list or strip that scrolls, the selected item
never sits flush against the edge it's moving toward. It's kept a fixed distance from that edge:
the fade's height plus its own, so the next item shows past it, unless the selection is the first
or last item. The distance is the same whether the next thing is an item or a section heading, so
once the list scrolls each key press moves the selection the same amount on screen. This applies
vertically (menus, dropdowns, pickers) and horizontally (the launcher's property rail). Any side
that has more content past it shows a gradient edge fade. *(2026-10-20, launcher project, from a
Dev window note; the fixed distance 2026-12-11)*

**Why:** from review: "the one that my cursor is currently selected shouldn't be the rightmost one.
There should be one more still partially in view, if it's not the very last one, and the same
would apply to the left side… bind this as a UX pattern that we use all the time." Keeping the next
*row* in view instead made a press that crossed a heading scroll by the heading and a row at once,
so the selection jumped where the eye didn't expect it.

**Do instead:**

- Keep the selection in view with `revealRow(list, row, rowSelector, { axis, fade })` from
  `packages/ui/src/list-fade.ts`, never `scrollIntoView` or hand-rolled scroll
  maths. `axis` is `'y'` (the default) for a list, `'x'` for a strip such as the launcher's
  property rail; `fade` defaults to `LIST_FADE_PX` (`MENU_FADE_PX` in a menu). The first row scrolls to the very start and
  the last to the very end; any other is kept the fade's height plus its own from the edge
  (`revealSpan` in `virtual.ts`, which a windowed list uses from the numbers). A row under the pointer is
  left where it is: hover never scrolls. Every launcher list, Settings, CaptureHistory and the
  rail use it, and MentionPopover's / and @ menus follow the same rules.
- The fades: `listFade()` (same file) for a vertical scroller, `edgeFade()` from
  `edge-fade.ts` for a horizontal strip.
- Fade only the sides that have more content, and drop each fade when the list reaches that
  end.

## 21. The pointer takes a list's active row only after it moves

A list or menu that opens, filters, re-renders or scrolls under a still pointer keeps the row the
keyboard starts on. Only a real pointer move hands the active row to the pointer, and a key hands
it back. No more than one row ever looks active. *(2026-10-20, launcher project)*

**Why:** from review: "when a menu is spawned and the cursor is on an item, even though the cursor is
hidden, that item gets an active class, but then the item that the keyboard nav defaults to also
gets an active class. So two get active classes… It's also something we should apply app wide."
Browsers fire `mouseover`/`mouseenter` (and, after a scroll or a layout change, a `mousemove` at
the same spot) for whatever row ends up under a pointer that never moved, and paint `:hover` on
it.

**Do instead:**

- Put `{@attach pointerIntent({ onhover })}` from `packages/ui/src/pointer-intent.ts` on the
  list (or menu content) element. It stops moves that didn't move at the list, so per-row
  `onpointermove` / `onmousemove` handlers inside it only see real moves, and it calls
  `onhover(row)` once for each row a real move enters (`rows` sets the row selector; the default
  is the option / menuitem roles and `[data-index]`). Make that row the active one: keyboard and
  pointer share one active index, so ↓ carries on from the hovered row.
- Never take the active row from `onmouseenter`, `onmouseover`, `onpointerenter` or
  `onpointerover` on a row.
- While the keyboard has the list (from when it opens, after any key, after it scrolls), the list
  carries `data-pointer-idle`. Write row `:hover` styles so they don't apply inside it, e.g.
  `.list:not([data-pointer-idle]) .row:not(.sel):hover`, or in a row component
  `.row:hover:not(:global([data-pointer-idle]) *)`.
- Pass `resetOn` (the query or the results) when the list can re-render under the pointer without
  a key; `onidle(idle)` reports when control changes hands. Outside a Svelte template use
  `watchPointerIntent(node, options)`; to test one event, `isRealPointerMove(event)`.
- The kit has it built in: DropdownMenu content and sub-content, Select content and Combobox (so
  ContextMenu and every kit menu too). So do the launcher lists, the popup flow list, Drafts,
  CaptureHistory, Settings, the / and @ menus, the data picker's options, the destination picker,
  the formula reference list, the DraftChooser, Reader's font menu and the Dev Tools list.

**Enforced by:** `parasol-check` (`pointer-intent`) flags a list row (`role` option / menuitem*) with an
enter/over handler, and a row with a move handler in a file that doesn't use `pointerIntent` (a
row component inside another file's list says so in a comment naming `pointerIntent`). Tests:
`packages/ui/src/pointer-intent.test.ts`.

## 22. Typing in a list's search scrolls it back to the top

When a menu's or list's search text changes, the list scrolls back to its top, with the first
match highlighted. *(2026-10-20, the launcher's ⌘K Actions, launcher project)*

**Why:** from review: "If I start searching in a drop down menu at all, and I was previously scrolled
down it, search should take me back to the top. That should also be a rule that applies
everywhere." A list that keeps its old scroll offset hides the first match above the view.

**Do instead:**

- Put `{@attach searchScrollsToTop(query)}` from `packages/ui/src/search-scroll.ts` on the
  list's scroller (or `searchScrollsToTop(query, () => scroller)` on the list when an outer box
  scrolls). It does nothing when the list opens, so a list can still open on its chosen row.
  Outside a template, call `scrollListToTop(el)` when the query changes.
- Highlight the first match on a new query, not the chosen row.
- Already in place: the kit Combobox and searchable ContextMenu, the launcher's lists (Find, ⌘K,
  Jump, choices, page data, icon/cover), the popup flow list, Settings, Capture History, the / and
  @ menus, the data picker's options, the destination picker, the icon picker, Reader's font
  menu, the Display menus' font list (FontPicker) and the Dev Tools list.

**Enforced by:** `packages/ui/src/search-scroll.test.ts` for the helper; whether a list uses it is
review.

## 23. Every tooltip is the kit Tooltip, never a native `title`

A tooltip is the one kit Tooltip: the same look, delay and keyboard behavior in the extension,
the Canvas and the desktop shells. A native `title` attribute draws the browser's own tooltip, in
the wrong look, with another delay, never on keyboard focus, and invisible to screenshots and
tests. *(2026-10-20, on the UI Canvas: "the Canvas has no real tooltips.")*

**Why:** The extension routed every tooltip through the kit Tooltip (candidate 28, shadcn's
default look), but the Canvas and the desktop shells were built later and fell back to `title=`
(about 107 of them in src/canvas/app, plus the sidebar's rail labels).

**Do instead:**

- **Extension:** `{@attach tooltip({ text })}` (`tooltip.svelte.ts`) or the
  `tooltip` prop of Button and RevButton.
- **Canvas and desktop shells:** `{@attach shellTooltip('Reload')}` from `@parasolui/ui/desktop`
  (packages/ui/src/desktop/shellTooltip.svelte.ts). It works on any element inside a DesktopShell and
  takes `{ text, keys }`. Text is plain text; a `\n` is a line break.
- **An icon-only control gets one** (and an `aria-label`): a button with no visible text, a
  segmented option whose label is hidden, a collapsed rail's row. A control with a visible label
  needs one only when it says something the label doesn't (what it does, why it is disabled, the
  full text of a truncated label).
- **Shortcuts are `keys`, not text:** `shellTooltip({ text: 'Fit everything', keys: '⇧1' })` shows
  the chips of rule 16; never write "(⇧1)" into the text.
- Keep `title` only where it isn't a tooltip: an iframe's name, or a component's own `title`
  prop (PageHeader, EmptyState, SidebarItem, CvSelect), which hands it to a tooltip.
- A short segmented-switcher label with its full text behind it keeps that text as a tooltip,
  the kit one (SegmentedControl option `title`).

**Enforced by:** `parasol-check` (`native-tooltip`) flags a native `title` on an element, a link,
a button or a kit Button (an iframe's `title` is allowed).

## 24. Every focusable thing shows the one focus ring

Anything that takes keyboard focus shows the kit focus ring, the same ring everywhere: a 2 px
ring in the theme's focus color (`--parasol-focus-ring-color`; in the default theme the brand tone,
`--primary-text`, a soft blue-white in dark), 2 px outside the element
(2 px inside when the element touches a clipping edge). A text toggle has 2 px × 4 px of padding
so the ring never touches its glyphs. One ring, never stacked with a halo; never cut off; its corners follow the
element. *(2026-10-21, keyboard-a11y project: preset 3, tuned for the
extension, was picked in a focus gallery; one ring, never cut off and round corners from a review
in Chrome, feedback 1. 2026-10-24, designer critique 31: the ring took the brand tone and a 2 px
gap instead of the stark strong foreground at 1 px.)*

**Why:** the audit found 43 places that hid the outline with nothing in its place, and about a
dozen home-made halos in four different colors. A keyboard user lost track of focus in the
flow editor, the launcher and Settings. In review, rows left to Chrome showed a blue ring inside the
white one, controls at a clipped edge (Add file, a formula's flask, the editor header, the
Capturing dialog's options) showed a ring with sides missing, and fields with no radius showed
a square box.

**Do instead:**

- Let the kit's global `:focus-visible` rule (`packages/ui/styles/app.css`) draw it. It covers every
  focusable element, rows with `tabindex` included, so none falls back to Chrome's own two-tone
  ring. Never write `outline: none` / `outline-none` on a focusable element without a replacement.
- **One ring only.** The ring is the outline and nothing else: never a box-shadow halo
  (`box-shadow: 0 0 0 3px var(--ring)`), a `focus-visible:ring-*` utility or a second outline
  color (`var(--primary-text)`, the accent) with it or instead of it. A state that is not focus
  (a dropdown that is open, a picked avatar) shows as a fill or its own mark, never as a ring.
  Text fields keep their `--input-ring` halo and draw no outline (rule 8).
- **A field's ring follows the keyboard, not the caret.** A text field (input, textarea,
  contenteditable) matches `:focus-visible` when clicked too, so a ring on its wrapper
  (`.parasol-focus-within`) shows only while `<html data-focus-source="keyboard">` (set by a Tab in
  `installFocusSource`, `focus-fit.ts`) and goes at the next pointer press.
  Typing doesn't set it. A new field wrapper takes `.parasol-focus-within`; never draw its ring from
  bare `:focus-visible` or `:focus-within`. A bare field (input, textarea, contenteditable with no
  wrapper) draws no ring until a Tab either: `twglobal.css` hides the global ring on text fields
  unless `data-focus-source="keyboard"`. Every page's entry, the quick page included, installs
  `installFocusFit`, or its field rings never show. *(2026-10-22, the Name property drew the ring on
  every click.)*
- **Never cut off.** A ring that a clipping ancestor (`overflow` other than visible) would cut is
  drawn inside instead: `installFocusFit` (`focus-fit.ts`, installed by each
  page's entry) measures every focus and sets `data-focus-fit`, which moves the ring inside.
  So a control flush with a clipped edge (a header, a property value, a dialog's options) needs
  nothing. Use `.parasol-focus-inset` only where the ring should always sit inside (menu rows).
- **Corners follow the element.** An outline takes the element's `border-radius`, so the ring is
  as round as the control. An element with no radius of its own takes the control radius
  (`--parasol-focus-ring-radius`, 6 px) while it shows the ring; never give a focusable element
  `border-radius: 0`.
- Use `.parasol-focus-inset` (or `data-focus-inset`) on a row or field that sits flush against a
  scroller's edge, `.parasol-focus-within` on a wrapper whose inner editor (ProseMirror) takes the
  focus, `.parasol-focus` to force it on a custom element.
- **A menu row's keyboard highlight is its hover fill, not a ring** *(2026-11-24; macOS
  menus)*: a highlighted menu row (`menuItemClass`, `data-highlighted`) draws no outline when
  focused (`.parasol-menu-row` in app.css); the fill is the "you are here" mark, for the pointer and
  the keys alike. The current choice in a menu is a check, never a dot.
- **A small control's hit area is the whole value cell, not its glyph.** A 16 px checkbox sits in
  a `<label>` around its row's value, so a click anywhere on the value toggles it; the box stays
  16 px (critique 32). A menu's search field shows no halo until the person types, so the
  highlighted row is the one "you are here" mark (critique 20).
- In CSS, use the tokens: `--parasol-focus-ring-width`, `--parasol-focus-ring-offset`,
  `--parasol-focus-ring-offset-inset`, `--parasol-focus-ring-color`. Never `var(--ring)` (shadcn's
  strong-foreground ring color, kept for drop lines and selection marks), `--primary-text` or
  hand-picked colors on a focus rule.
- **The theme defines the ring** *(2026-11-24)*: `focus.ring` in each
  `semantic/color.<theme>.json` (CSS `--parasol-focus-ring-color`). A generated theme gets its brand
  tone (`text.primary-text`) unless its seed in `tokens/themes/` overrides `focus.ring`; a
  monochrome theme sets a monochrome ring (Yin white, Yang black). Width and offsets stay
  kit-wide in `packages/tokens/tokens/component/focus-ring.json`. `packages/tokens/build/focus-ring.test.ts` checks
  that every theme sets both rings and that Yin and Yang have no hue.
- **The ring glides, it doesn't blink, between nearby controls** (flourish 40, `focus-glide`).
  On Tab or an arrow key inside one region (a switcher, a menu, the property list, any
  `[data-focus-glide]` container) the ring travels from the old control to the new one over
  `--parasol-duration-fast`, transforms only; a pointer, a far jump, another region or scroller,
  reduced motion and forced colors jump as before. Opt a list of controls in with
  `data-focus-glide`; never animate a control's own outline to fake it. Docs: docs/shadcn.md,
  "Gliding focus ring". *(2026-10-24, designer critique: flourish 40.)*
- **A container never draws the ring.** An element that holds focus only to park it (a dialog or
  alert dialog's card, the kit's dialog, sheet, popover and menu content, a scroll area's
  viewport, a `tabindex="-1"` wrapper marked `data-focus-park`) shows no outline, even when
  code focuses it right after a keyboard shortcut (⌘↵ made the whole Capturing card light up).
  The base rule skips these in `twglobal.css`; the real controls inside still get the ring. When
  a dialog opens, put focus on a real control as soon as it exists (the first option, or the one
  an auto-close countdown is on; rule 18, rule 32) and let the card hold it only until then.
- **Fit again once the layout settles.** A dialog that springs in or grows a section leaves its
  controls outside their clip on the first frame. `installFocusFit` measures again every frame
  while an animation or transition around the focused element is running (at most 1.5 s), and on
  resize, so the first focus is as right as the tenth. Cheap: it stops the moment nothing moves.
- A list whose active row is the visible cursor (aria-activedescendant) needs no ring on the
  list itself; say so in a `/* focus-ok: <reason> */` comment (any focus-ok exemption needs its reason).
- The ring fades in over 80 ms and falls back to the system color in forced-colours mode.

**Enforced by:** `parasol-check` (`outline-none`, `hover-reveal`, `no-dead-key-handler`; `focus-halo`
warns on a ring utility or box-shadow ring on focus; `icon-button-name` warns on an icon-only
button with no name; `field-ring`, against the repo's baseline
(`parasol-check-baseline.json`), counts a text field's ring drawn from a bare
`:focus-visible` / `:focus-within` with no `data-focus-source` gate or `.parasol-focus-within`),
and `packages/ui/src/focus-fit.test.ts`.

**The ring lives in the kit only.** `@parasolui/ui/styles/app.css` declares `:focus-visible` once (and the
inset ring for menu rows and options); an app imports it, and its own stylesheet never redeclares it, and app code never writes
`outline:` for focus. A part that needs a different place for the ring changes
`outline-offset` or uses the token. *(2026-10-22, both test apps redeclared it.)*

**Enforced by:** `parasol-check`'s `app-outline` (rule 59), which flags `outline:` in app code.

## 25. A list's keys belong to the focused control first

A list that listens for ↑ ↓ ↵ Space on the document (so its search field keeps focus) hands a key
back when focus sits on a control that uses it. ↵ on a focused button presses that button, Space
toggles a switch, ← → move inside a tab strip. *(2026-10-21, keyboard-a11y project, audit FL-1,
ST-5, FE-3, LA-19)*

**Why:** ↵ on the flow list header's ⋯ ran the highlighted flow instead of opening the menu.

**Do instead:**

- Start every document-level list handler with
  `if (!inListKeyScope(event, { input: searchEl })) return` from `list-key-scope.ts`.
- A row's ⋯ menu opens with `menuKey(event)`: ⌘K / Ctrl+K, ⇧F10 or the ContextMenu key.
- Anything a pointer reveals on hover is reachable from the keyboard too: pair every `:hover`
  reveal with `:focus-within` (or the row's keyboard-active state).

**Enforced by:** `parasol-check`'s `hover-reveal` (rule 24) for a hover reveal; the list-key scope
is review.

## 26. A searchable list is a real combobox

A search field that drives a list is a `combobox`, the list a `listbox`, each row an `option`
with `aria-selected`, and the field points at the active row with `aria-activedescendant`. A
screen reader then hears the highlight a sighted user sees. *(2026-10-21, keyboard-a11y project,
audit pattern 3)*

**Do instead:**

- Spread `comboboxProps`, `listboxProps`, `optionProps` and `groupProps` from
  `packages/ui/src/listbox-combobox.ts`, and move with `listKeyMove` + `moveIndex` (wrap,
  Home/End, PageUp/PageDown, skipping rows that can't be picked).
- A listbox holds only options and groups. A button (sort, delete, add) goes outside it. When
  the look needs rows and buttons side by side, keep the listbox an empty element that owns its
  options and groups through `aria-owns` (the popup flow list, the DraftChooser).
- The kit Combobox, the launcher's lists, the popup flow list, Drafts, the / and @ menus, the theme
  picker and the Display menus' font list (common/display-menu/FontPicker) use it.

**Enforced by:** `parasol-check` (`listbox-button`) and
`packages/ui/src/listbox-combobox.test.ts`.

## 27. Focus never falls to the page

When the focused thing closes or disappears (a dialog, a popover, an inline editor, a deleted
row), focus goes back to what opened it, or to the nearest sensible neighbor. It never drops to
`<body>`. *(2026-10-21, keyboard-a11y project, audit pattern 4)*

**Do instead:**

- Kit Dialog, Sheet and Popover content do it already.
- Elsewhere: `rememberFocus()` before opening, then `restore({ fallback })` on close;
  `restoreFocusOnClose()` as an attachment on an overlay's root; `focusAfterRemoval(items,
  index, fallback)` after deleting a row (the next row, else the previous, else the fallback). All
  in `packages/ui/src/restore-focus.ts`.
- Cross-references: rule 18 (dialogs), rule 19 (toasts).

**Enforced by:** `packages/ui/src/restore-focus.test.ts` for the helpers; whether a screen uses
them is review.

## 28. Change you can't see from focus is announced

When something changes that focus doesn't already tell a screen reader (a result count, a row
moved, a capture finished, a save failed), say it with `announce()`. *(2026-10-21, keyboard-a11y
project, audit pattern 6)*

**Do instead:**

- `announce(text)` from `packages/ui/src/announce.ts` (polite); `{ assertive: true }` only for
  errors; `{ root: shadowRoot }` inside a content-script shadow root. One pair of live regions per
  document, shared with the kit Toaster.
- Don't announce what the focused control already says, and don't announce every keystroke:
  debounce result counts.

**Enforced by:** `packages/ui/src/announce.test.ts`.

## 29. A modal overlay makes everything behind it inert

While a modal overlay is open (a dialog, the launcher, a card sheet, the can't-run-here card),
nothing behind it can be tabbed to, clicked or read out. Non-modal popovers and menus leave the
background alone. *(2026-10-21, keyboard-a11y project, audit pattern 7)*

**Do instead:**

- `inertWhile(() => open)` on a known background element; `inertSiblings(el, { except })` for an
  overlay rendered inside the popup (ref-counted, so nested overlays work); `pageModal(frame, {
  ariaHidden: false })` for an extension frame over a web page. All in `packages/ui/src/inert.ts`.
- On a web page, never set `aria-hidden` on the host page: Reader and Readability read it.
- Toasts and tooltips stay reachable (`except`).
- Kit Dialog content and the card dialog (so Sheets too) do it already, through `modalRoom()` in
  `packages/ui/src/modalRoom.ts`. It releases before focus returns, so the opener can take it.

**Enforced by:** `packages/ui/src/inert.test.ts` and `packages/ui/src/modalRoom.test.ts`.

## 30. Groups of controls are one Tab stop

A toolbar, a radio group, a segmented control or a grid of swatches is one Tab stop; the arrow
keys move inside it, Home/End jump to the ends, and Tab leaves. *(2026-10-21, keyboard-a11y
project, audit pattern 8)*

**Do instead:**

- `{@attach rovingFocus({ orientation, itemSelector })}` from `roving-focus.ts`.
  The checked item holds the stop; `activateOnMove: true` for radios and segmented controls;
  `typeahead` for long sets.
- Settings-style pages (a list of rows, one control each) use the row cursor instead:
  `rowCursor()` from `row-cursor.ts`. ↑ ↓ move by row, ↵ / Space enter the
  row's control, Esc steps out one level, and the active row shows only in keyboard mode.

- Exception: a segmented view switcher that sits in a toolbar (the flow editor's Properties /
  Content tabs) gives every segment a Tab stop; roving focus is for lists and menus.
  `{@attach tabStops()}` from `tab-stops.ts` on the kit Tabs list does it
  (←/→ still move, Enter/Space choose, focus alone never switches the view).

**Enforced by:** `packages/ui/src/roving-toolbar.test.ts` for a toolbar (one Tab stop, arrow keys
inside) and `packages/ui/src/components/roving-kit.test.ts` for the kit's Tabs, RadioGroup and
ToggleGroup (one Tab stop, arrows loop, Home and End); other groups are review.

## 31. Number keys pick only from a small fixed set

In a menu or dialog with 2 to 9 choices that don't change while it is open, keys 1–9 pick the
matching option at once, and each row shows its number as a key chip (rule 16). Judge it the way
Raycast or Linear would. *(2026-10-21, keyboard-a11y project: never on the launcher, the
main action menu, or a long or searchable list.)*

**Do instead:**

- `{@attach quickPick({ items, onPick })}` from `quick-pick.ts`, or the kit
  ContextMenu's `quickPick: true`. `quickPickKeys` gives no numbers to fewer than 2 or more than 9
  pickable rows.
- Never where digits are input: a search, a number field, a list that filters as you type.
- In place: the screenshot menu, the Capturing dialog's actions, the DraftChooser.

**Enforced by:** `packages/ui/src/quick-pick.test.ts`.

## 32. Initial focus on entry

Arriving on a screen puts focus in its main control, however you arrive: a launcher or search
result, a menu item, a click, Back, a dev reload. Focus never starts on `<body>`, and you never
Tab past the header to reach the list. *(2026-10-21, keyboard-a11y project: "keyboard
focus should be set invisibly… I can press ↑/↓ because focus is in the list.")*

**Why:** opening a Settings page from the popup search left focus nowhere, so a keyboard user had to Tab
past Back to reach the rows.

**Do instead:**

- **Where focus goes:**
  - A list screen: the list (its first row, or the row you were on).
  - A list driven by a search (the flow list, History, the Settings list, the launcher): the
    search field. The list is its combobox (rule 26).
  - A form screen (the flow editor): the top of the form, so Tab reaches the first field. Never a
    field on its own, because a field opens its picker. A flow's "Focus on open" setting overrides
    this.
  - A screen with one job (Add connection): its primary action.
  - A dialog: rule 18 (its first field, else its primary button).
- **A list arrives quiet.** Focus is in the list and the row cursor is armed, but no ring and no
  fill show. The first ↑ or ↓ (or Enter) shows the cursor on the first row, or on the remembered
  row when coming back. It doesn't move or press anything. The next key moves. Home, End and
  letters act at once. Enter never opens a row you can't see is selected: it reveals first, and
  opens on the next press (2026-10-21).
- **Keyboard and mouse arrive the same way.** Both get working arrows, and both are quiet. We
  don't show the ring on a keyboard arrival, because the list would light up a row nobody picked,
  and the screen reads the same either way. A search field shows its caret, which is cue enough.
  A primary action keeps the browser's rule (a keyboard arrival shows its ring), because Enter
  would press it.
- **Back restores the row you left**, quietly: the Settings list's page row, a sub-page's row, the
  flow you opened on the flow list. Rule 27 covers anything that closes.
- Use `focusOnEntry(el)` or the `initialFocus(target)` attachment from
  `initial-focus.ts`. On a row cursor, use `cursor.arm(index)` or
  `focusRow(index, { quiet: true })`. They mark the element `data-quiet-focus`, which hides the
  ring (`twglobal.css`) until the next key, a pointer press or a blur. A row style that fills on
  `:focus-visible` adds `:not(:global([data-quiet-focus]))`.
- Don't take focus from something the user is already in. `initialFocus` acts only while focus is
  lost, inside the screen, or in the menu that opened it.
- **Data views (`@parasolui/views`): Notion's model.** Going to a view (a sidebar row, a Go to key or
  command) calls ViewHost's `focus()`, which puts focus in the layout quietly; first load and a
  reload don't. When focus is nowhere (on the body), a moving key goes to the first view on screen
  in reading order (the left one, or the top one when stacked). The first ↓ selects the first row.
  **⌘↵ opens** the selected row; **↵ never opens a page** (in a table it edits a value you can type
  into, and does nothing on one it can't). **Delete / ⌫ deletes the selected rows** with an Undo
  toast (rule 97); on selected values in a table it clears them, an edit. **⌘/ opens the row's
  menu** at it, the right-click menu, with focus in it; its items show their keys (⌘↵ Open, ⌫
  Delete). Esc closes the open page first, then lets go of the selection, and closing keeps your
  place: ↓ moves on from the row that was open, and focus in the page comes back to the view.
  *(2026-11-21, from a model-built test app: ↵ didn't open from the table, Esc sent ↓ back
  to the top, and a sidebar click left ↑ ↓ in the sidebar. Notion's keys won.)*

**Enforced by:** `packages/ui/src/initial-focus.test.ts`; in the data views,
`apps/catalog/tests/views-keyboard.spec.ts`, which runs on main and on a pull request labeled
`full-e2e`.

## 33. Theme effects are fixed levels that keep the rules

A visual layer the user controls on a theme (glow, a CRT screen, a terminal font) is a theme
effect: shared, offered by a theme, picked as a preset (Off · Subtle · Full) with Customize
underneath. *(2026-10-21: "have the contrast floors and blur rules, but allow
overrides in specific cases.")*

**Why:** free 0–100 sliders for the hacker extras that could blur text and drop contrast
below anything readable. A named level is a point we can check.

**Do instead:**

- Named levels or a toggle, never a free range for users. Contrast floors hold at every level;
  an overlay declares its worst alpha and the build checks it over every text role.
- No blurred text and no text color changes, unless the effect declares a named **waiver** with
  a reason and a hard limit. A waiver is never in a theme's default preset, and is badged in
  Settings. Blurred text is `filter: blur()`, or a `backdrop-filter` on the screen overlay
  (`#parasol-fx-screen`, which lies over all text).
- **Glass is allowed** without a waiver: a `backdrop-filter` on a panel blurs what is behind the
  panel, not its text, and the extension's theme check (`npm run theme:check` there) measures that text over the worst backdrop <!-- ref-ok: the extension's code -->
  (darkest and lightest surface, and white and black over a web page). *(2026-10-26, J15.)* Glass
  needs its Solid fallback: no filter and an opaque fill under `prefers-reduced-transparency` and
  forced colors. Use the `--parasol-glass-*` tokens (`packages/tokens/tokens/semantic/glass.json`), which carry it,
  or write the `@media` rule.
- Moving parts are off under reduced motion (the OS or Disable animations), not slowed. Effects
  are off in print and forced colors, and never run on the host page.
- The controls show only while the theme on screen offers effects, and the choice is kept per
  theme. To add one, register its levels, moving parts and waivers in
  `packages/tokens/tokens/effects.json`, write its rule in a file in `packages/tokens/tokens/effects/`,
  and list it in the themes that offer it in `packages/tokens/tokens/resolver.json`. The header of
  `packages/tokens/build/effects.ts` has the details.

**Enforced by:** `packages/tokens/build/effects.test.ts` (registry, waivers allowlist, glass
vs text blur and the glass fallback). Contrast at each level on real screens is review.

## 34. No descriptor text under titles or menu options

A menu, dropdown or picker row is its label, with an icon or check if it needs one. A card, panel,
section or list row is its title. Don't write a second, muted line of explanation under either
("Filled before you capture", "Notes, screenshots and page data, for any workflow").
*(2026-10-21: "I don't want models to generate descriptor text underneath menu options
unless I ask for them." 2026-10-22, on the Scratchpad card: "update our design system so agents
don't add description text to things underneath their titles unless I ask. It's a habit that bloats
UIs.")*

**Why:** The descriptions made lists and cards tall and noisy, and good labels already say what a
thing does.

**Do instead:**

- Name the thing so it reads on its own ("When workflow opens", "Only when I click").
- Put anything the user still needs to know in a tooltip on an info icon next to the title or
  control, or in the field's help text.
- A second line that is real data (a page's URL, a workflow's database) is fine. Explanatory copy
  is not.
- Only add descriptions when they're asked for in that place.
- The rule is about *our* explanatory copy. Text that comes from the data source (a product's
  blurb, an article's summary, a record's notes or category) is content, and showing it is fine.

## 35. A sidebar has one left edge and an even highlight inset

The header title or logo, every row icon, the section labels and the footer content (an avatar, an
account line) start at the same x. The selected and hover row background is inset the same from the
sidebar's left and right edges. Row gap stays tighter than the section gap.
*(2026-10-22, from a "cleaning up a slop sidebar" before/after.)*

**Why:** A footer avatar 8px left of the icons, or a highlight that touches the right border while
it floats 8px off the left, reads as unfinished.

**Do instead:**

- In `@parasolui/ui` the edge is the sidebar pad plus a row's own 0.5rem. Rows and labels carry it; put
  non-row footer content in the footer as it is (the footer adds the 0.5rem for anything that is
  not a row or section).
- The list pads both sides by the pad and reserves no scrollbar gutter. With no scrollbar the
  right inset equals the left; a scrollbar, when the list overflows, sits outside the pad.

- An app doesn't move a row's icon to make room for a tile or badge round it; it draws the tile
  round the icon (a box-shadow) into the row's padding, so the icon stays on the column.
  *(2026-12-13, the Notes demo's folder tiles pushed its folder icons 4px off the footer's.)*

**Enforced by:** `packages/ui/src/desktop/desktop.test.ts` ("Sidebar edges") for the kit's own
edges; `parasol-check` (`sidebar-icon-column`) for app CSS that moves a row's icon (a margin, an
inset or a transform on `.parasol-sidebar-icon`); and `apps/catalog/tests/sidebar-edges.spec.ts`,
on every pull request, which measures the catalog's sidebar in each layout (Flush, Floating, Inset,
Islands): every row icon, the footer's included, on one column, and the sidebar's header on the
main area's center line (rule 90).

## 36. Spacing grows from the inside out

Four spacing roles, smallest to largest: the **gap** between related items, the **inset** inside a
container, the **section gap** between sections, the **page pad** between content and the edge of
its area. Each is at least as big as the one inside it, and the gap is strictly smaller than the
inset: `gap < inset ≤ section gap ≤ page pad`. Use the role tokens (`--parasol-gap`, `--parasol-inset`,
`--parasol-section-gap`, `--parasol-page-pad`, listed in design-tokens.md), never one number for all four.
*(2026-10-22, on a before/after where everything was 20px: "if the app feels off, it's
probably the spacing". The fix set the inner spacing smaller than the outer.)*

**Why:** When the gap between cards equals the padding inside them, equals the space between
sections, equals the page margin, nothing groups. The eye can't tell which things belong together.
Items that are closer read as related, and the outside of a thing is roomier than its inside.

**Worked example, desktop** (`[data-parasol-density='desktop']`):

| Role | All 20 (feels off) | Inside out |
| --- | --- | --- |
| Gap between cards | 20 | 12 |
| Padding inside a card (inset) | 20 | 16 |
| Gap between sections | 20 | 32 |
| Page pad | 20 | 40 |

**Popup** (the default, tighter density): gap 8, inset 12, section gap 16, page pad 16. The page
pad matches the section gap there because the popup has no room to spare; the order still holds.

**Do instead:**

- Reach for the role that names what you are spacing, not a pixel value or a space step.
- Raise the outer levels before the inner ones when a layout feels cramped or flat.
- A control's own height and a row's height (`--parasol-control-h-*`, `--parasol-row-h`) are sizes, not
  spacing roles.
- Chrome that sits at a window edge (a header, a table's first column) uses `--parasol-gutter`, which
  is never bigger than the page pad.

## 37. A list pane has one box edge and one content edge

In a list pane (a search field over rows, like an inbox's middle column), the search field's box
and every row's highlight share one left and one right edge, and so do the header's title and its
controls and any filter menus: boxes line up with boxes. The search icon and each row's thumbnail
or icon share one content edge, a row's own padding inside that. The scrollbar
sits in its own gutter past the box edge, with a gap from the highlight.
*(2026-10-22, on a desktop tool's list pane: the title, the search field and the row
highlights each started at a different x, and the highlight ran past the search field into the
scrollbar. 2026-11-11, on a design site: the title, the switcher and the filter
menus sat a row's padding further in than the search field and the items.)*

**Why:** Three left edges a few pixels apart read as a mistake, and a highlight wider than the field
above it looks unfinished. This is rule 35's sidebar edge, for the list beside it.

**Do instead:**

- Use the kit list pane (ListPane, ListSearch, ListHeader from `@parasolui/ui/desktop`). The edge is `--parasol-list-edge`
  from the pane's start (8px at the desktop density) and `--parasol-list-edge-end` from its end, which
  is wider only while a scrollbar takes the room (16px). With nothing to scroll both sides are the
  same, and the bar and search field over the rows move with them (`paneEnd` marks the pane; put it on
  a scroller of your own). *(2026-12-28, on the Notes demo's list of two notes: the room kept for a
  scrollbar that wasn't there looked lopsided.)* Never widen the start to match the end: that's room
  no one uses. *(2026-12-27, measured in 27 apps: rows start 8 to 13px in and their text 16 to 20,
  and the apps that keep room for a scrollbar keep it at the end alone.)*
- The bar over it (ListHeader, a view's toolbar, PageHeader, DetailPanel's bar) starts its title and
  ends its last icon on the content edges, `--parasol-gutter` and `--parasol-gutter-end`; a button's own padding hangs out past
  it (`barEdges`), as a row's highlight does. Two bars side by side use the same edges.
- ListSearch carries both edges and its own air above and below; put it straight between ListHeader and ListPane, with no wrapper.
- Filter menus above the rows go in ListToolbar, which carries the two edges; anything else above
  the rows (tabs) takes the same two edges, not its own padding.
- The scroller is `.parasol-scroll-inset`, and while it scrolls `scrollbar-gutter: stable`: the thumb keeps 3px from the
  pane's edge and at least 4px from a highlight (rule 10).

**Enforced by:** nothing yet. Measure the left and right of the search field and the first row; they
match to the pixel.

## 38. A header spans only the panes it describes

A bar's width is the width of what it's about. A list's title and count sit over the list column,
not across the list and the detail beside it. Each pane in a split has its own bar, all the same
height, so their bottom lines meet in one line.
*(2026-10-22: "We have a habit of making the top bar cover both the middle pane and the
right one, but there's not a good reason to do so... it just steals vertical room for the right
pane.")*

**Why:** A full-width header over a list and a detail holds the list's facts, so the detail gives up
its height to a bar that says nothing about it.

**Do instead:**

- In a MasterDetail split, put the list's header in the list pane (ListHeader) and the detail's
  bar (‹ ›, actions) in the detail pane (DetailPanel). Both are `--parasol-control-h-md` plus the inset
  tall.
- A PageHeader across the whole main area is for a single-pane page (Settings, a dashboard).
- On a phone, each stacked pane keeps its own bar; the sidebar button goes in the list's.

**Enforced by:** nothing yet.

## 39. A list that can pass 120 rows virtualizes

A list whose rows come from data (a fetch, a sync, a search) renders only the rows in view once it
can hold more than 120. *(2026-10-22, a desktop tool rendered all 1,300+ rows of a list at once)*

**Why:** Thousands of rows in the DOM make the first paint, every search keystroke and every
selection change slow, and the scroll janks.

**Do instead:** use `ListPane` (`@parasolui/ui/desktop`): it windows past 120 rows (`WINDOW_FROM` in
`@parasolui/ui/list`) with same-height rows, and keeps the keyboard, the pointer intent and the
peek reveal working on rows that aren't in the DOM yet. A table of values is `DataTable`; a long
one pages or filters.

**Enforced by:** `parasol-check` warns (`virtualize`) about a `role="listbox"` that renders its
rows with `{#each}` in an app's `.svelte` file that uses neither `ListPane` nor `windowOf` (from
`@parasolui/ui/list`).

## 40. A category gets a hue; a status gets StatusBadge

Color a *kind* of thing (a label, a folder, a calendar, a chart series) with one of the 18
categorical hues, `--parasol-hue-<name>` with `-text` and `-tint` (`@parasolui/tokens/hues`). Color a
*state* (ok, failed, syncing) with StatusBadge's tones. Never a raw color. *(2026-10-22)*

**Why:** Category chips that were all gray read only by word. Hand-picked colors drifted below
contrast in dark and sepia. A hue never means good or bad, so a red label isn't read as an error.

**Do instead:**

- `<Tag hue="teal" label="Design" />` for a category pill, `<Meter hue>` / `<MeterList hueOf>` for
  bars, `<Media hue>` for an image backdrop, `<SidebarItem hue>` for a dot in a nav row.
- Your app maps its own categories to hue names (`{ work: 'blue', home: 'green' }`); the hue
  names describe the color, not your data.
- Give the word as well as the color; color is never the only signal.
- Text in a hue is `-text` (4.5:1 on the page and on its tint in every theme); `--parasol-hue-<name>`
  is for dots, bars and fills (3:1).

**Enforced by:** `packages/tokens/build/hues.test.ts` (contrast in every theme).

## 41. Names come from the source

Show the name the data source gives a thing. Never make one by title-casing a slug or an id
(`o-brien-cafe` → "O Brien Cafe"). *(2026-10-22)*

**Why:** Slugs drop punctuation, accents and symbols ("O'Brien Café", "AT&T", "São Paulo",
"Señor Frog's"), so a made-up name is wrong exactly where it matters.

**Do instead:** ask the API for its display name (many return one per language, or a `name`
beside the `slug`), and fall back to the slug only when there is none.

## 42. One set of breakpoints

Lay out by the window's size class from `@parasolui/ui/viewport`: `phone` (one pane at a time,
the sidebar is a drawer), `compact` (side by side, the sidebar starts as a rail) and `wide` (the
sidebar starts open). The widths are `@parasolui/tokens/viewport`'s `BREAKPOINTS`. *(2026-10-22)*

**Why:** Every tool guessed its own breakpoints, set the sidebar mode once at start, and kept a
desktop rail on a phone.

**Do instead:**

- Follow `viewport.size` reactively; a size class sets where the layout *starts*, and the user's
  open or close wins until the size class changes.
- On a phone, `SidebarDrawer` replaces the Sidebar and `MasterDetail` stacks the list and detail.
- A part that depends on its own width (MasterDetail's `stackBelow`) measures itself, not the
  window.

## 43. A search placeholder names what it searches

A search field's placeholder says what can be searched: "Search by name or number", "Search mail",
"Search flows by title". Never a bare "Search". *(2026-10-22)*

**Why:** The magnifier already says it is a search; the placeholder is the only place left to say
over what, and which fields it matches.

**Do instead:** pass `placeholder` to ListSearch (required) or SearchField; name the thing, as in
"Search fonts" or "Find a property". A placeholder is not a label: the field still needs an
`aria-label`.

**Enforced by:** ListSearch's dev warning, and `parasol-check` (`bare-search-placeholder`, which
warns and never fails a run).

## 44. A divider in a rail or toolbar is the rail Separator

A line between groups of icon buttons (a sidebar rail's sections, an annotator toolbar's tool
groups) is `<Separator variant="rail">`: centered, the same space above and below it, inset from
the edge to the icon column. In a sidebar rail SidebarSection draws it in place of its label,
with the space the sections already have above it duplicated below; the first section has none
(a line right under the panel toggle divides nothing). Never a hand-set margin on a plain
Separator. *(2026-10-22, test-app review: short rules with uneven gaps above the type dots and the
gear; a divider jammed under the panel toggle; the Annotator's own `mx-1 my-1.5`, 6a7987545.)*

**Why:** Each tool spaced its dividers by eye, so the gap above differed from the gap below and
from the pitch of the buttons.

**Do instead:** vertical rail Separators keep 0.375rem above and below and 0.25rem beside;
horizontal ones are inset 0.5rem and take their vertical space from the container's gap. Give
the container that gap rather than the line a margin.

## 45. Icon buttons hover with one fill

Every icon button (a sidebar toggle, a detail bar's ‹ ›, a header's menu, a picker's icons) hovers
with `--parasol-icon-hover-bg`, defined once in `kit.css`. Never a local `--…-icon-hover-bg` or a
fresh color. *(2026-10-22, the data picker had three live fixes for its own icon hover
color: 02f404928, 9eddaf33d, 048efe65e.)*

**Do instead:** `background: var(--parasol-icon-hover-bg)` on `:hover:not(:disabled)`; selected icon
buttons keep their fill (rule 6).

## 46. Rows of one list share a row height; sibling controls share one height

Label / value rows (DetailFields) and meter rows (MeterList) are `--parasol-row-h` tall with the same
gap, so a detail pane's sections keep one pitch; two sections side by side align at the top.
Controls that sit side by side (a search field, its filter, a button) share one height from
`--parasol-control-h-*`. *(2026-10-22, test-app review: About rows had a 30px pitch, stats a 27px one.)*

**Do instead:** never set a row's height or gap in an app; when a pane needs more air, change the
density token. Put two sections in a grid with `align-items: start`.

## 47. Slugs read as words; counts and positions have one formatter

Data that arrives as a slug (`mr-mime`, `special-attack`, a lowercase type) is shown as words
through `humanize` (ListRow and Tag take `slug`, a DetailFields field takes `slug: true`).
Counts are `formatCount` ("1,351"), positions and filtered counts are `formatOf` ("4 of 1,351"),
all from `@parasolui/ui/desktop`. *(2026-10-22, the Haiku-2 test app showed "4 of 1351" and lowercase
slugs.)*

**Do instead:** never call `toLocaleString()` or build "N of M" by hand in a page.

## 48. A list beside its detail always has a selection, and the detail owns its loading state

A master-detail page selects the first row on load (`ListPane` `autoSelect`, off while the panes
are stacked on a phone, where a selection opens the detail), so the detail is never empty beside
a full list. While the selected item loads, the detail is `DetailPanel` with `loading`: its
skeleton, never an EmptyState or a "Loading" line. When only the body is on its way and the
title is known, use `DetailSkeleton`. *(2026-10-22, test-app review: both apps hand-rolled
this; Haiku-2 showed an EmptyState reading "Loading".)*

## 49. Running text is Prose

A paragraph in a detail pane or page (a description, a flavor text, a note) is `Prose`: a
readable measure, the body line-height and a text role (rule 2). A hero picture in a wide pane is
`Media` with `maxHeight`: it fills the width, keeps its ratio, never grows taller than the limit,
and the artwork sits centered, never stuck to the left. *(2026-10-22, both test apps styled the
flavor text differently; Haiku-2's 15rem square sat left in a wide pane.)*

**Enforced by:** `parasol-check` (`raw-img`, which warns and never fails a run) for a picture that
isn't `Media`; running text in `Prose` is review.

## 50. A page's header and settings come from the kit

A header's sidebar button on a phone is `onmenu` on ListHeader or PageHeader (the icon, the
"Sidebar" tooltip and the accessible name are the kit's), never a hand-built Button in a
`leading` snippet. A screen that is one data view has no header over it: its sidebar button is
`MenuButton` at the start of ViewHost's toolbar (its `onmenu`), so a phone shows one bar, never a
ListHeader stacked over the view's toolbar. A setting (a label and its control) is `SettingRow`, not a bare span beside
the control. A choice among a short row of things with pictures is `Tile`. *(2026-10-22,
test-app review; the view's `lead` 2026-11-21, haiku-5 stacked two bars on a phone.)*

## 51. Neighboring bars share side padding, radius and the outer icon's x

Bars stacked in one column (a search row under a tab row, a toolbar under a header) share the
same side padding and corner radius, and their outer icons sit at the same x. *(2026-10-22,
02f404928: the data picker's search row was inset differently from the bar above.)*

## 52. A hover or selected fill has padding; it never hugs its content

The highlight behind a row, chip or item extends past its text and icon by the row's own
padding (0.5rem in a list or sidebar). A fill that touches the glyphs reads as a clipped box.
*(2026-10-22.)*

## 53. Inline icons are sized in em and sit on the baseline

An icon inside a line of text is `1em`, vertically aligned with the text, so it scales with the
font and never shifts the line. A free-standing icon uses a size token. *(2026-10-22, the data
picker's brand icons matched Lucide's size after c6b76c7ef.)*

## 54. A hue that means a state is not also a category hue on the same screen

If amber means "favorite", no category (a department, a label) is amber on that screen; pick
the state's hue from the status tones and give categories the rest. *(2026-10-22, the Opus test app:
the amber star beside a category tag that was also amber.)* Status → StatusBadge, category → Tag (rule 40).

## 55. An icon names the object

The icon for a thing is the thing, or the closest Lucide symbol for it: a zap is not "Artworks".
When the app's own object has no symbol, add one to the app's icon module (`#app-icons`, see packages/ui/README.md) instead
of borrowing an unrelated one. *(2026-10-22, the Haiku-2 test app used a zap for its main collection.)*

## 56. Selection is a fill; it never changes font weight

A selected row, tab, chip or tile is shown by its fill (`--parasol-tint-active`, plus a stronger text
color where the surface has one), never by a heavier font weight: a weight change reflows the
label and shifts the layout under the pointer (Spotify's approach). It keeps the fill under the
pointer (rule 6). *(2026-10-22, replacing the earlier "fill plus a second cue" wording.)*
The fill is never the only cue: the selected label or icon goes to `--foreground` from muted
(tabs: `--parasol-tab-text` → `--parasol-tab-text-active`; the Settings sidebar mutes the pages it isn't
showing and lifts the open page's icon). *(2026-10-24, critique #33: a 13% fill is 1.4:1.)*
The same cue is on the kit Toggle and minimal active Button (text to foreground when pressed),
the desktop list and table rows, Tile and picture browser (text to foreground-strong when
selected), the theme tiles (name to foreground), and an open Flow row (icons lift; High Contrast
outlines it). High Contrast also outlines `[data-selected]`. *(2026-10-24, critique follow-up)*

## 57. A tool that can't be used grays out; it doesn't disappear

A disabled tool, button or tile stays where it is in `--disabled-foreground`, with a tooltip that
says why when that isn't obvious. Hiding it moves the others and hides that the feature exists.
*(2026-10-22.)*

## 58. A switcher never wraps its toolbar

A segmented switcher (tab or mode toggle) never pushes its toolbar onto a second line. Use short
labels (the full label in the tooltip) and show the long ones only when the container is wide
enough (container queries, not the window's width); secondary buttons go icon-only in narrow
spaces rather than wrapping. Every switcher in an app matches the others: same height, border,
padding, radius and selected style. No switcher has a track (a filled strip behind its options):
the chosen option is marked by its own fill (`--parasol-tint-active`), the others by the hover fill.
*(A standing preference, moved here 2026-10-22; related: rule 7, a
setting that can wrap is a dropdown. No track: 2026-11-20.)*

**Every bar steps down the same way.** A toolbar (any bar of controls) is a container (`@container`)
and decides its form from its own width, never the window's, in this order as it narrows:

1. Full labels on tabs and switchers.
2. Short labels or icons only (the full label in the tooltip); secondary buttons icon-only; a
   search field gets shorter.
3. A search field becomes a search button that opens the field.
4. A switcher with more than two choices becomes a dropdown showing the current choice.
5. Rarely used actions (undo, redo) move into a ⋯ menu, and a row of like buttons (Properties,
   Filter, Sort, Group) folds into one button that lists them.

It never wraps, clips, scrolls sideways or slides under a pane beside it. Set the breakpoints
where the next form would no longer fit with the widest content it can hold (the switcher's
longest set of choices), and check the bar at the narrowest its pane allows. *(2026-11-12, the
YouTube Preview size switcher ran under the right pane.)*

**A bar with more than a few controls has these forms built in.** Any top action bar that holds
a switcher plus several buttons, or a search field plus buttons, steps down; it is not left to
overflow. Nothing in it shrinks under its neighbor (`flex-shrink: 0`): the bar picks a smaller
form instead. *(2026-11-13, the data views' toolbar ran its Group button under the search field
when a row's page opened beside it.)*

**The kit's bars do it for you.** PageHeader's actions and ListToolbar fit themselves, and the
SegmentedControl and BarButton inside them step down on their own: `short` labels, then icons only
(the label moves to the tooltip), then the switcher as a menu and a `primary` button icon-only
(`BAR_STEP`). Most pages need no snippet and no step of their own. *(2026-11-20.)*

**Do instead** (a bar of your own): put `fitBar` (`@parasolui/ui/toolbar`) on the bar, and
`provideBarStep(() => step)` so kit parts in it follow. It measures the bar and picks the
largest form that fits, with no breakpoints to guess: the bar steps down exactly when its content
stops fitting and back up when it fits again. Each part reads the step: SegmentedControl's
`labels="hide"` (icons only) and `collapsed` (a menu), PanelButton's `labels="hide"`, a
SearchField or a search button, a button or a ⋯ menu item. `@parasolui/views`' toolbar is the model. A repo
without the kit copies `fit-bar.ts` (one file, imports only svelte).

**Enforced by:** `parasol-check` (`toolbar-fit`, a warning: a bar with a switcher and other controls
that nothing measures), and in a test by `sweepBar` (`@parasolui/checks/bar-sweep`), which sweeps
any bar from wide to narrow and back.

**Checked by:** a browser test that sweeps the bar from its widest to its narrowest and fails if
any control is cut off, overlaps its neighbor or the bar grows a second line
(`apps/catalog/tests/toolbar.spec.ts`, which runs on main and on a pull request labeled
`full-e2e`). Write the same sweep for a new bar.

## 59. App CSS uses tokens, not raw values

An app's stylesheets and component styles take sizes, type and spacing from the tokens
(`--parasol-*`, rule 36), never a raw `rem`/`px` length, `font-weight` number or `line-height` of
their own, and never an `outline:` of their own (rule 24) or a `<button class>` with its own
`:hover` (use the kit's Button, rule 45). *(2026-10-22, the Opus test app's detail was full of
them.)*

**Enforced by:** `parasol-check` (`app-raw-value`, `app-outline`, `app-button-hover`) flags these
in app code, against the repo's baseline (`parasol-check-baseline.json`). The baseline is a
ratchet: it can only shrink. Fix a violation and run `parasol-check --update-baseline` to lower it.

## 60. Theme contrast: "faithful" never goes below AA

A seeded theme picks a contrast level: `faithful` (the palette's own text colors, WCAG AA),
`standard` (the extension's 12/10/7/4.5 ladder) or `high` (AAA, solid surfaces, state never by color
alone). Faithful bends the ladder for the palette but never its floors: meaningful text keeps
4.5:1 and borders, icons and the focus ring 3:1 on every surface, or the build stops.
*(2026-10-23.)*

**Why:** Ports like Everforest looked washed out or wrong when pushed to the 12:1 ladder, but a
theme that can't be read is not a theme.

**Do instead:** a palette that can't make AA even at `faithful` gets a darker or lighter page
(say why in its `$description`), not an override below the floor. A seed picks its level with
`"contrast"` (left out, it is `standard`), as `packages/tokens/tokens/themes/everforestLight.json`
(`faithful`) and `highContrastLight.json` (`high`) do; `CONTRAST_LEVELS` in
`packages/tokens/build/theme/seed.ts` lists the levels.

**Enforced by:** the generator's solver (`packages/tokens/build/theme/derive.ts`),
`packages/tokens/build/theme/theme.test.ts` and the theme check's `floors`
(`packages/tokens/build/theme/checks.json`).

## 61. A move's duration follows its distance; a sheet rises 40% with a fade

Small fixed-size things (a chevron, a popover, a row) keep their ladder step. A move whose full
travel is drawn and varies with the layout (a drawer, a long scroll glide) takes its duration
from `travelDuration(distance)` in `@parasolui/ui/motion` and never from ms numbers of its own:
`fast + 0.3 ms per px`, clamped to `slow`-`page`. Exits run at 70% of the entrance. Under reduced
motion or Disable animations the duration is 0. *(2026-10-23, the Settings sheet made up its own
version.)*

A sheet that covers the card does not draw its whole travel: it rises 40% of its own height
while it fades in, over the `page` step (300ms) on the `sheet` ease
(`cubic-bezier(0.32, 0.72, 0, 1)`), and leaves the same way backwards at 70% on `exit`. The
Scratchpad (`pad-up`) and the Settings sheet (`sheetRise` in `@parasolui/ui/motion`) both do this,
from one definition, and a scrim behind a sheet fades over the same duration. There is no
longer, slower "sheet" duration. *(2026-10-23, a full-height slide on the front-loaded `sheet`
curve jumped hundreds of px in the first frames and read as fast and overshooting; the
Scratchpad's 40% + fade was the timing that felt right.)*

**Why:** a fixed duration is too slow for a short hop and too hurried for a full-card slide, and
every hand-rolled formula drifts from the ladder. A sheet that travels its full height on a
sharp curve overshoots the eye; a short rise with a fade lets the curve settle gently. People
also wait on a leaving surface, so it should get out of the way faster than it arrived.

**Do instead:** call `travelDuration(layoutPx)` for a drawer or glide, with `{ out: true }` when
closing, `min`/`max` for a different band, and `reduced` from the Disable animations setting.
Inside the popup card convert screen distances with `layoutLength` first. For a sheet over
the card use `in:sheetRise out:sheetRise={{ out: true }}` (or `RISE_FROM`, `--parasol-duration-page`
and `--parasol-ease-sheet` in CSS), not a hand-written slide.

**Which step, for what** (2026-10-24, designer critique #16: three durations and two curves were
in use with no rule): hover and press feedback is `fast` on `standard`; a state change in place
(a checkbox, a switch, a row) is `base` on `standard`; a menu or popover arrives over `base` on
`enter` from 96% toward its trigger with a fade, and leaves over 70% of `base` on `exit`
(`menuMotionClass`); a dialog the same (`dialogMotionClass`, and the surface Dialog's CSS: `base` in,
70% out, `enter` / `exit`); a switcher's pill rides the `snappy` spring (`slidePill`); a layout swap
(one column to two) takes `travelDuration` of how far the edge moved, on `in` (`swapLayout`).
A Tailwind `transition` class with no duration gets `base` / `standard` (kit.css
`--default-transition-*`); add `duration-(--parasol-duration-fast)` for hover. Name the properties:
never `transition: all`.

**Enforced by:** `packages/ui/src/motion/travel.test.ts`, `rise.test.ts`, `leave.test.ts` and
`swap.test.ts` for the helpers; `parasol-check`'s `layout-transition` (rule 12) for
`transition: all`; use is by review.

## 62. Interface text uses the five-step type scale

Every piece of interface text is one of five steps: caption, label, body, title and heading
(`--parasol-type-*` in CSS, `text-caption` ... `text-heading` in markup). Each step is its own size,
the same at the compact (default) and desktop densities, a step up at large:

| Step | Compact and desktop | Line | Large (`data-parasol-density="large"`) |
| --- | --- | --- | --- |
| caption | 12 | 16 | 13 |
| label | 13 | 18 | 14 |
| body | 14 | 20 | 16 |
| title | 16 | 22 | 18 |
| heading | 20 | 28 | 20 |

No fractional sizes, no Tailwind `text-xs`/`text-sm`/`text-base`, no raw px or rem. A line's
weight carries its role (400 text, 500 buttons and names, 600 titles and section headers); between
two buttons the fill carries emphasis, not the size. *(2026-10-24, designer critique #11: nine
sizes, six of them fractional, made neighboring rows look slightly off. #14: Actions was 13/500
and Capture 13.5/600. 2026-11-22: the desktop apps read small and cramped beside
Notion, so the desktop ramp is a step up: 14 body, as Notion's rows, properties and sidebar.
2026-12-13: the compact density takes the same ramp; its 12 / 12 / 13 / 14 / 18 had caption and
label the same size.)*

Body is the only body size at a density: a field's value, a table cell, a property's value, a
dialog's message and a calendar day are all body, so a title-sized line never sits among them.
Title is a screen or card title and nothing else. Don't use Tailwind's older
`--text-xs/sm/base/xl` or `--parasol-font-size-N` in CSS: write the step. (Tailwind's sizes are
the steps under other names, so markup copied from elsewhere still lands on the scale: `text-xs`
is caption, `text-sm` body, `text-base` title, `text-xl` heading.)

**A page's own text** (rule 98) is a reading size a step over the interface around it:
`--parasol-type-page-body` 16 on a 26px line, headings `--parasol-type-page-h1` 30, `-h2` 24, `-h3` 20,
and the page's title `--parasol-type-page-h1` beside a view or `--parasol-type-page-title` 32 when the page
fills the view.

**Not interface text:** a capture's own content (the content editor, the Notion page preview),
the Reader's article. They keep their own sizes.

**Named one-offs** (`font.named` in `packages/tokens`, `--parasol-type-*`): each is one element and
may not be reused. `--parasol-type-field-name` is the Name field at the top of a flow's properties,
16 / 600 (kept bold); `--parasol-type-usage-number` is the AI tools > Usage page's total
spend, 30 / 650; `--parasol-type-chart-number` is a ChartCard's headline number, 26 / 500 (a
display figure over a chart; 2026-11-23). Another one needs a reason and a line here.

**Glyphs** (emoji and letters drawn as text): in a row, menu or button icon slot a glyph is the
icon size, `--parasol-icon-sm` (14) or `--parasol-icon-md` (16), so it lines up with the Lucide icons
beside it; inline in a line of text it is `1em`. In its own tile, avatar or cover chip it is a
ratio of the box, `calc(box * var(--parasol-glyph-ratio))` (0.55: an emoji in a tile, avatar or
picker cell), `--parasol-glyph-ratio-fill` (0.8: it fills the box, a page icon on a cover, the
launcher preview) or `--parasol-glyph-ratio-initial` (0.4: a letter in an avatar). Never a bare px.

**Enforced by:** `parasol-check` (`type-scale`, against the repo's baseline
(`parasol-check-baseline.json`); it reads raw px/rem, Tailwind steps, `var(--text-*)` and
`var(--parasol-font-size-N)`, size custom properties such as `--parasol-input-text-size`, and
inline styles). Lower the baseline with `parasol-check --update-baseline`.
Sizes: docs/design-tokens.md, "Type scale".

## 63. Two icon sizes and one stroke

An icon is `--parasol-icon-sm` (14) in a 24px button, a row, a menu, a tab or a chip, and
`--parasol-icon-md` (16) in a 28px button or as a row's leading object icon. Every outline icon
draws at `--parasol-icon-stroke` (1.75; Lucide's own 2 reads heavy at 14px beside 13px text). An
inline icon in a line of text is `1em` (rule 53), so a 12px chevron in a 12px breadcrumb is
fine. The Notion page and database marks are drawn as Lucide outlines (`lucide:file-text`,
`lucide:database`), not filled glyphs. *(2026-10-24, designer critique #26: icons at eight sizes
and a 1px-stroke outlier.)*

**Enforced by:** the kit's `packages/ui/styles/app.css`, which sets the stroke for every
`stroke-width="2"` icon. Nothing in this repo checks the sizes; review does.

## 64. Two icon-button sizes, one Switch, one Back

A square icon button is 28 (`--parasol-icon-button-md`, kit `size="icon-sm"`) or 24
(`--parasol-icon-button-sm`, kit `size="icon-xs"`), nothing between and nothing bigger. 28 is for
chrome bars (headers, footers), for 40px tool bars (kit `size="icon-bar"`, which never gets
smaller on screen below 100%), where it matches the tab switchers beside it, and for buttons
beside a 28px field; 24 is for dense rows (a property row's end, the cover's hover actions, a
card's header). Every switcher app-wide is 28 on the outside and never wraps (rule 58): tab switchers
are 28 (`--parasol-tab-height`), and the kit's SegmentedControl and Tabs are 28 (`--parasol-control-h-md`)
with 24 choices in it and no track behind them. Back is the header's 28px button at x 7 with a 16px icon on every screen,
and what follows it starts at x 39. One Switch: 32×18 with a 14px thumb (the kit's only size; it has no `size` prop). *(2026-10-24, designer critique #25, #28, #29. Icon-button sizes
were fixed by hand twice in October and drifted back each time, because nothing measured them.
2026-10-24, Q2: tool bars' buttons and switchers went from 24 to 28.)*

**Enforced by:** review. Nothing in this repo checks it.

## 65. Settings rows pick from options with a dropdown

A Settings row that chooses between options (Time format, Effects, an effect's level, the Usage
breakdown) is the kit dropdown, the same one the rest of Settings uses, never a segmented
switcher. A switcher stays for views and modes in a toolbar (rule 58), not for a setting. On / off
is the 32×18 Switch (rule 64). A `SettingOption` has no `radio` type, so a row can't opt back in.
*(2026-10-24: "we don't use a switcher component anywhere else in Settings"; the Hacker
theme's effects alone had six.)*

**Enforced by:** review. Nothing in this repo checks it.

## 66. A property's value is never cut; its row can stack

A property row shows its whole value: no line clamp, fade or ellipsis on a value that isn't being
edited, the Name included. By default the name sits on the left and the value on the right,
wrapping to as many lines as it needs. Any property can be switched to **Stacked** (the name on
its own line, the value full width under it) from its name's menu, Layout. The name is never
dropped, because it is the button that opens the property's menu. The choice is a per-flow
setting on the flow property (`config.layout`, `property-layout.ts`), saved
and synced with the flow like Hide / Show. *(2026-10-24, from the Name layout gallery,
design/designer-critique/name.html: option 2 is the default for every property, option 6 is the
Stacked choice; option 5, no label, was rejected.)*

**Enforced by:** review. Nothing in this repo checks it.

## 67. A theme repaints and reshapes, never re-lays-out

A theme may change colors, radii, outline width, shadows, the font (metric-matched; a font that
can't be matched, such as a monospace one, only as a font effect that presets the user's own App
or Editor font setting), icon stroke and press motion; never a control height, padding, gap, row height, type size or the popup scale.
It does all of it through tokens the components already read (`packages/tokens/tokens/semantic/shape.json`, the
`--parasol-shape-*` variables); a theme never ships CSS that targets a component. Edges are drawn
inward (inset box-shadow or a negative outline offset) so no box grows, and hard shadows go only
where a parent can't clip them (menus, dialogs, filled buttons). *(2026-10-24, Neo-Brutal, the
first Pro theme that changes shape.)*

**Enforced by:** the effects build (`packages/tokens/build/effects.ts`), which refuses an effect
whose CSS sets a font without `"font": "app"` or `"editor"`, and a font effect that sets anything
but fonts (tested in `packages/tokens/build/effects.test.ts`). Nothing in this repo checks that a
theme leaves the layout alone; review does.

## 68. A mode that hides the chrome shows how to leave it

Focus (writing mode) slides the bars away. While it is on, the top bar carries a ghost icon
button with the mode's own icon (`lucide:focus`) just left of ⋯, labeled "Exit focus mode" with
the chord in its tooltip; clicking it ends the mode and the button fades out (`FocusExitButton`,
the header's 28px icon button, the same in the flow list header and the flow editor header). The
bar still returns on the pointer at the top edge, so the button is seen the same way ⋯ is. Modes
that leave every bar in place (Paper, Hemingway) get none: ⋯ is always there to turn them off.
*(2026-10-24, users were left in Focus with nothing saying how to get out.)*

**Enforced by:** `apps/catalog/tests/focus-mode.spec.ts` (Focus mode's Exit Focus Mode button,
left of ⋯, leaves the mode), which runs on main and on a pull request labeled `full-e2e`.

## 69. No color literals: every color is a token

A component never writes a color: no `#hex`, `rgb()`/`rgba()`, `hsl()`, `oklch()`, `color()`, no
named color (`white`, `black`, `red`) as a color value, no Tailwind palette class (`bg-white`,
`text-red-500`, `bg-black/10`) and no arbitrary one (`bg-[#fff]`). A `var(--token, #fff)` fallback
counts too: drop it. *(2026-10-25, hard-coded colors kept coming back and broke dark, sepia, HC
and the shaped themes.)*

**Do instead:**
- Use a token: `var(--parasol-…)` / `var(--color-…)` in CSS, a token class (`bg-background`,
  `text-muted-foreground`, `border-border`, `parasol-bg-primary`) in markup. The list:
  docs/design-tokens.md; the source: `packages/tokens` (`npm run tokens:build`).
- No token for the color? Add a semantic one in `packages/tokens` (every theme gets a value and
  the theme contract checks it), never a one-off variable in the component.
- `transparent`, `currentColor`, `inherit` and a token's channels (`rgb(var(--x) / 0.5)`) are fine;
  a mask's alpha (`mask-image: linear-gradient(#000, transparent)`) is not a color and isn't counted.
- **Data colors are data.** Notion's ten colors, a user's picked annotation color, the swatches a
  user chooses from: keep them in ONE palette module and mark it. Either name the file
  `*.palette.ts` (or `.palette.js`), or put a `// palette-data: <what these colours are>` comment in
  its first five lines. The same comment on a single line (or the line above it) exempts just that
  line, for a one-off data color in a bigger file.

**Enforced by:** `parasol-check` (`color-literal`, against the repo's baseline
(`parasol-check-baseline.json`); token/theme sources, generated files and tests are
exempt), the Claude Code hook and CI (below).

## 70. Buttons are the kit Button

A clickable control that acts like a button is the kit Button (`import { Button } from
'@parasolui/ui/button'`, with its `variant` and `size`), never a hand-styled `<button>`. RevButton and
the legacy Button (`common/button/`) are retired (batch 3): `no-legacy-buttons` fails an
import of either. A 24px icon button is `size="icon-xs"` with `size-(--parasol-button-h-sm)
data-parasol-button="icon"`. *(2026-10-25; legacy buttons retired 2026-10-26.)*

**Exceptions** (not counted): a `<button>` with a `role` (a listbox option, tab, radio, menu
item: rows and tabs are not Buttons), one styled with the kit's `buttonVariants(…)` /
`parasolButtonVariants(…)`, one rendered inside a kit `{#snippet child({ props })}` and the kit's own
components (`packages/ui`). A
deliberate exception (a whole card that is one target) takes a `<!-- button-ok: <reason> -->`
comment on the tag or the three lines above it.

**Enforced by:** `parasol-check` (`raw-button`, against the repo's baseline
(`parasol-check-baseline.json`), in an app's own code).

## 71. Dark code blocks sit a step above the page

In a dark theme a code block, and code inside running text, is one step lighter than the page
(`--parasol-code-bg`, `surface.raised-1`), never darker. A near-black page (OKLCH lightness under
0.2: Warm Studio Dark, Yin, High Contrast Dark, Hacker, Terminal Amber) takes a bigger step, and its
inline code also has an edge (`--parasol-code-inline-edge`). In every dark theme a Reader block's border is `--parasol-code-edge`, the chat
block's hairline (`tone.edge` all but vanished on the raised fill). Light
themes keep their quiet `bg-1` well. *(2026-10-25: code blocks should sit lighter than
the page, the way Dark does it.)*

**Why:** the generator stepped `bg-2` below the page, so most dark themes sank their code into a
darker hole, unlike Dark. Dark's own step barely shows on a near-black page, hence the bigger one.

**Do instead:** paint code with `--parasol-code-bg` (blocks) or `--parasol-code-well` (code in running
text; inline code adds `box-shadow: inset 0 0 0 1px var(--parasol-code-inline-edge)`), never `--color-parasol-bg-1`
or `bg-2`. Details: [design-tokens.md](design-tokens.md#code-blocks-in-dark-themes).

**Enforced by:** `packages/tokens/build/theme/codeWells.test.ts` (every dark theme: never darker
than the page; one step up, a bigger one when near-black; code text 4.5:1) and
the theme check's `code` (`packages/tokens/build/theme/checks.json`).

## 72. Every text is solved on the fill it sits on

A text color keeps its floor (4.5:1, 7:1 in High Contrast) on every fill a component paints it
on, not only on the page: a hovered or selected row, a secondary button and its hover, a key chip,
a tooltip, a control's fill, a tag. Each of those pairs is listed in the text-on-fill map
(`packages/tokens/build/theme/textOnFill.ts`), and the theme generator solves every text token on
all of its fills. Where the text already passes it is left alone; where it can't pass at any
lightness, the fill moves away from it as little as it can, hue kept. *(2026-10-26: any
new theme, including a bespoke Pro theme, passes contrast by construction.)*

**Why:** the ladder was solved on the page surfaces only, so text that passed on the page failed
on the washes and fills components put under it. Everforest Light and Dark had over 400 contrast
failures in the theme check, nearly all of them text on a hovered or selected row, and each one
was found by looking.

**Do instead:** paint text on a fill with the token solved for that fill
(`--color-parasol-btn-secondary-foreground` on a secondary button, `--color-parasol-kbd-foreground` on a
key chip, `--color-parasol-control-placeholder` on a select, `--color-parasol-status-*` in a status pill). When you paint a text token on a fill
the map doesn't list, add the pair to the map; never pick a stronger rung by eye or mix a color
in the component. See
[design-tokens.md](design-tokens.md#text-on-every-fill).

**Enforced by:** `packages/tokens/build/theme/textOnFill.test.ts` (every pair in all 30 theme
files), the generator's solver (`derive.ts`, `rules.ts`) and the theme check's `on-fill`
(`packages/tokens/build/theme/checks.json`).

## 73. Every font a user can pick fits

The App and Editor font settings offer fonts much wider than Geist (Geist Mono runs up to 1.65×
as wide on some strings). In any of them, UI text is never cut off or ellipsised, a switcher
never overflows or wraps (rule 58) and a toolbar never takes a second line. Boxes may grow and
move: a wider font is the user's choice. Lay components out so they hold for any font, never for
one: flexible widths and `min-width: 0`, a label that may wrap to a second line, a short label
with the full one in `title` and a container query for the long one (rule 58), icon-only
secondary buttons in narrow spaces. Data that may be ellipsised (a page title, a database name, a
URL, a menu row's current value) keeps its whole text a hover away: `fullTextTitle()`
(`full-text-title.ts`) puts it in `title` while it doesn't fit.
Never a pixel width tuned to one font, and never a font-specific override.
*(2026-10-26, J17: Geist Mono as the App font cut off about 10 texts per scale.)*

**Enforced by:** review. Nothing in this repo checks it: try the screens you touched in the
widest font offered.

## 74. Motion stops for reduced motion and for Disable animations

Every transition, slide, morph and smooth scroll checks both the system's reduced-motion setting
(`prefers-reduced-motion: reduce`) and Settings → Disable animations, and stops for either: the
change happens at once (or as a short fade where something appears). Loading spinners and progress
bars keep moving, since a frozen spinner reads as a hang. This covers new motion, the kit
(`@parasolui/ui` motion parts, the `--parasol-duration-*` tokens) and UI drawn on the web page by the content
script, which can't read settings and gets the flag from the popup.
*(2026-11-01, settings audit D5: Disable animations reached almost nothing.)*

**Do:** an app's Disable animations calls the kit's one switch, `setMotion('reduced')` from
`@parasolui/ui/motion`, which puts `data-parasol-motion="reduced"` on the root. In script, read one
helper (`motionReduced()`, or `getAnimationDuration()` in the extension), never
`matchMedia('(prefers-reduced-motion…)')` alone, and never a fixed duration or a static
`motion.duration` token in a Svelte transition. In CSS, use the `--parasol-duration-*` tokens, which go
to 0 under `:root[data-parasol-motion='reduced']` as well as the media query.

A surface that opens and closes (a menu, popover, tooltip, Dialog, Sheet or the lightbox)
crossfades over `--parasol-duration-fade` under both, with no scale or slide, instead of cutting
(`packages/ui/styles/motion.css`, `dialog-surface.css`, `lightbox.css`, `leaveMenu`). Put such a
rule under the media query and under `:root[data-parasol-motion='reduced']`, outside every layer.

## 75. A link from data goes through the guard

A value that came from a file, an API, a paste or another person never goes straight into an
`href` or a `window.open`. It passes a link guard first, and what the guard refuses is shown as
plain text. A `javascript:` address in a URL field, a saved document or a source's answer would
otherwise run as script on the app's own page when clicked, with everything the page can reach.
*(2026-11-14, an app's security audit: LinkValue and the editor's link mark took any address.)*

**Do:** use `webHref` from `@parasolui/ui/value` for a value that should be a web or mail address,
`appHref` for a control's own `href` that may also be a path or a hash inside the app, and the
editor's `safeHref` inside `@parasolui/editor`. Check on the way in (parse, paste, import) and again on
the way out (render, open): a document loaded from saved JSON skips the way in. A link the code
writes out itself, or a constant, needs no guard.

**Enforced by:** `parasol-check` (`unguarded-link`). A link the code can vouch for takes a
`link-ok: <reason>` comment on the tag or line, or within the three lines above it.

## 76. A search field works the same everywhere

Every search or filter field in an app looks and behaves alike, so people never have to learn a
second one. *(2026-11-14, from an app's search-box audit and vercel-labs/ui's Input, Field and
Combobox.)*

**Why:** An app grows a dozen searches (a pane's filter, a popover's picker, the command bar). If
one has an × and the next doesn't, if Escape clears one and closes the other, people stop trusting
any of them.

**Do:**

- **Shape:** a magnifier at the start, the text, and the × at the end once there is text (rule 9).
  The field is one control tall (`--parasol-control-h-md`, 32px; 28px in a dense pane). The × is a
  `--parasol-control-h-xs` square with a 14px icon, muted, with the hover tint; no gap is kept for it
  while the field is empty.
- **The ×:** a real `<button type="button">` named "Clear search" (`aria-label`), with the tooltip
  "Clear" and the Esc key chip. Pressing it doesn't take focus from the field (prevent default on
  pointerdown), and after it clears, focus is in the field. A disabled field shows no ×.
- **Escape:** with text in the field, Escape clears it and stops there (`stopPropagation`). With the
  field empty, Escape goes through, to close the popover, dialog or list around it. Never mind an
  Escape that is ending an IME composition.
- **Attributes:** `type="search"`, `autocomplete="off"`, `spellcheck="false"`, and an `aria-label`
  naming what it searches (rule 43). Hide the browser's own ×
  (`::-webkit-search-cancel-button { appearance: none }`), so only the app's × shows.
- **Text size:** at least 16px on touch screens (`parasol-field-text`, rule 113), or iOS zooms the
  page when the field takes focus.
- **Placeholder:** muted, and still 4.5:1 against the field (it is text). It names what is searched
  and ends without "…" (rule 43).
- **A slow search:** a spinner may sit where the × goes while the first results load; once there is
  text to clear, the × wins.
- **Lists:** a search above a list is the list's combobox (rule 26): arrows move through the list
  while focus stays in the field, and typing scrolls the list to the top (rule 22).

**Do instead:** ListSearch or SearchField in the desktop kit; in an app on its own copy of the kit,
one SearchInput part (magnifier, field, ×) and one ClearButton for the fields that can't use it,
never an × built again in each place.

**Enforced by:** the lints of two of its parts, `search-clear` (rule 9) and
`bare-search-placeholder` (rule 43), which warn and never fail a run; the rest is review.

## 77. A placeholder that doesn't fit ends in "…"

When an input's placeholder is longer than the field is wide, it ends in an ellipsis ("…"), never
cut off mid-letter at the field's edge. *(2026-11-19, from an app's search field whose placeholder
"Search Fast fall's sections and settings" stopped hard at "sett".)*

**Why:** A clipped placeholder reads as a bug, and a word cut in half ("sett") reads as a different
word. The ellipsis says there is more, and that the field is just narrow.

**Do:** give every text-like `<input>` `text-overflow: ellipsis` (Tailwind `truncate` or
`text-ellipsis`). An input already clips its overflow, so that is all it needs. Do it once, in the
app's base CSS (`input { text-overflow: ellipsis }`), rather than per field. The typed value gets
the same "…" while the field isn't focused, which is fine. A `<textarea>` wraps, so it needs
nothing. The "…" is drawn by CSS, never written into the placeholder text (rule 43). Still write a
placeholder that fits the field's usual width where you can: the ellipsis is the fallback for a
narrow pane, not a reason to write a long one.

**Do instead:** in an app on the kit, nothing: kit.css (in parasol.css) ends every input's
overflowing placeholder in "…", and the kit Input, SearchField, ListSearch, Combobox and TagPicker
all get it.

**Enforced by:** `parasol-check` (`placeholder-ellipsis`, which warns and never fails a run). It is
skipped in a repo with a base rule for every input, or one that loads the kit's stylesheet. A field
that must clip takes an `ellipsis-ok: <reason>` comment on the tag, or within the three lines above
it.

## 78. A table in a pane fills the pane's width

A data view's table never leaves the right side of its pane blank: when its columns add up to less
than the pane is wide, the title column grows to fill it. *(2026-11-19, from an app's table, fixed 2026-11-13, and a
project page whose Tasks table stopped two thirds of the way across. Narrowed to the title
column 2026-12-07: a new property took a share of the blank and came out extremely wide.)*

**Why:** A table that stops short reads as unfinished, and its last column's rule and the add
button float in the middle of the pane. The title is the column whose values run longest, so it
takes the spare width; every other column keeps its type's width, so a property added later starts
at that width (about 200px, as in Notion) and no last column stretches to the edge.

**Do:** use the kit's Table (`@parasolui/views`): it measures its pane and grows the title column if
nobody has sized it by hand. A column sized by hand keeps its width; with the title sized, the
blank stays blank and the add column's track runs on to the pane's edge, so the header and the row
rules still do (that was a choice). Dragging a column's edge pins every column at the width it
shows first, so only that one moves. Never set the table to a fixed width, or wrap it in a box
narrower than its pane.

**Enforced by:** the kit's Table (`packages/views/src/table/layout.ts`, tested in
`packages/views/src/table/layout.test.ts`). A table of your
own does the same.

## 79. A table of calculated values is a read-only data view

Values worked out from other data (a rollup, totals, a summary of other records) show in the
kit's data view like any records, read-only: a `CalculatedSource`, never a hand-made `<table>`.
*(2026-11-19, from an app's page whose numbers were a one-off table under the page.)*

**Why:** The data view gives sort, filter, group, hide, resize, copy and summaries for free, and
looks like every other table in the app. Read-only says plainly that nothing there is typed: to
change a value, change what it comes from.

**Do:** `new CalculatedSource(fields)` (`@parasolui/views`), and `source.refresh(rows, fields)` in an effect
whenever the data it comes from changes, which draws again only what came out different. It turns off editing, New row, deleting, moving, adding
or editing properties and Open (a row has no page). Give every field `computed`, saying what it is
worked out from: the header marks it calculated and the tooltip says how. Rows are the things
measured and columns the ways they're split (one per group), so a new group adds a column. Show an
empty state instead of an empty table when there is nothing to calculate from yet.

**Checked by:** review. `CalculatedSource` has no ability on (`calculated.test.ts`), and the
views hide what it can't do: Open, New row, the add-property button, the fill handle.

## 80. Picking one option from a menu closes it

Picking one option from a list in a menu (a section, a mode, a sort, a placement, a color) finishes
the task, so the whole menu closes, submenu and parent, and focus goes back to the button that
opened it. Checkbox and switch rows, which people flip several at a time, keep the menu open.
*(2026-11-19, from an app's Tasks and Reference section menus, which stayed open over the page they
had just switched to; 2026-12-09, issue #30, from the page ⋯ menu's Table of contents submenu.)*

**Why:** The pick is the whole job: once you have chosen, you want to see what changed, and an open
menu covers it and takes another click or Escape to clear. Notion, macOS menus and Radix all close
on a single-choice pick.

**Do:** build every single-choice menu row with the kit's `DropdownMenu.RadioItem` (or
`ContextMenu.RadioItem`) in a `RadioGroup`. It closes the whole menu on a pick; it takes no
`closeOnSelect`. A row with its own layout (a check on the right, a shortcut) uses
`indicator="none"` and draws from the `checked` its children get. Don't draw the current choice's
check on a plain `Item`, and don't give a row `role="menuitemradio"` by hand. A choice that previews
in place while you compare (a density, a paper color) is the one exception, and it's named:
`livePreview="<why it stays open>"`. `CheckboxItem` (check or switch) always stays open.

**Enforced by:** the kit's `RadioItem` and `CheckboxItem` (no `closeOnSelect` prop;
`packages/ui/src/components/dropdown-menu/choice-rows.test.ts`), and parasol-check
`single-choice-menu`.

## 81. A page of blocks selects whole blocks with a box from its margin

In any editor of several blocks (a page, notes, a reference), a press beside or between the blocks
and a drag draws a box, and every block it touches is selected as a whole, as in Notion.
*(2026-11-19, from the extension's content editor, brought to Parasol UI's page editor and
an app's Notes and Reference pages.)*

**Why:** Moving, copying or clearing several blocks by dragging a text selection across them is
fiddly: it starts and ends mid-word and misses pictures and clips. A box from the margin takes
whole blocks every time, and the margin is otherwise dead space.

**Do:** use the kit's `PageEditor` (`@parasolui/editor`): it has box selection built in. The box starts
anywhere in its host's box area (an element marked `data-box-select-area`, such as ItemPage's
page; else the editor's parent), outside the blocks and controls; mark parts of that area that
aren't the page's (a property list) `data-no-box-select`. With blocks selected: Backspace or
Delete removes them and ⌘Z brings them back selected, ⌘C and ⌘X copy and cut them, ↑ ↓ move and
⇧↑ ⇧↓ grow the selection, Enter goes back to typing at the end, Escape or a click lets go. A list
row takes its sub-rows along. A ProseMirror editor of its own adds `boxSelectPlugin()` and
`initBoxSelect(view, area)`.

**Checked by:** review. `packages/editor/src/extensions/box-select/box-select.test.ts` covers the
keys, undo and list rows.

## 82. In a dark theme, a fill on a surface sits lighter than it, never darker

A picked tab, a highlighted or selected row, a well or a chip inside a raised surface (a
popover, menu, dialog, card or panel) is one step lighter than that surface in a dark theme. Paint
these fills with tints of the text color laid over the surface (`--parasol-tint-hover`,
`--parasol-tint-active`, `--color-parasol-menu-highlight`), never with page-level fills (`--background`,
`--muted`, `--accent`). *(2026-11-19, from an app's stage and inspector searches, whose scope tabs and
highlighted row sat darker than their popover.)*

**Why:** in a dark theme light means near, so a fill darker than its surface reads as a hole cut
into it, not as the thing that's picked. Page-level fills are tuned against the page: on the
near-black page `--muted` and `--accent` are a step lighter, but a popover is already lighter than
both, so they sink below it, and `--background` sinks furthest. A tint is translucent, so it
lifts by the same step over whatever holds it: the page, a card or a popover. Rule 71 is the same
rule for code blocks.

**Do:** use the kit's switchers and menus, which paint with the tints. A hand-made pill or row
uses `var(--parasol-tint-hover)` for a hover or highlight and `var(--parasol-tint-active)` for the picked
one (Tailwind: `bg-(--parasol-tint-hover)`, `bg-(--color-parasol-menu-highlight)`). A switcher has no
track behind its options (rule 58). An app's global switcher styles that use `--muted` or
`--background` override them under `.dark`. Details: [rules/82.md](rules/82.md).

**Checked by:** review. In a dark theme, compare the fill with the surface under it (devtools'
computed color, or a screenshot's pixels): the fill must be the lighter one.

## 83. A small setting is a dropdown, not a segmented switcher

A setting that picks one of a few values (a size, a fit, a density, a direction, a unit) is a
dropdown showing the current value, never a row of segments. Segments stay only for switching
what you're looking at in place (a view's layout, a page's tabs), where every option is a place,
not a setting. *(2026-11-20, from the data views' Cards panel (Size: Small · Medium ·
Large, Fit: Fill · Fit); already the way in the extension and other apps.)*

**Why:** A switcher spends a whole row on a choice made once, draws a row of fills that competes
with the content, and has to be redesigned when an option is added or renamed (rule 7). A
dropdown takes one line at any width, reads as "Size: Medium" at a glance, and grows without
wrapping.

**Do:** the views' `PanelPick` with `search={false}` inside a panel, or the kit's `Select` or a
`DropdownMenu` with a `RadioGroup` elsewhere: the label on the left, the value (with its icon, if
it has one) in the trigger on the right. On/off is a `Switch`, not two segments. This replaces rule
7's "few, short options: segments" for settings.

**Checked by:** review: a `SegmentedControl` in a settings panel, popover, menu or dialog is a
dropdown.

## 84. A theme control says "Theme", never the theme's name

The control that opens the theme picker is labeled **Theme** (with the palette icon), not the
name of the theme in use. It opens the kit's `ThemePicker`, the two-column gallery with a preview
of each theme, through `ThemeMenu` (`@parasolui/ui/theme-picker`), over the app's one `createTheme` state
(`@parasolui/ui/theme`). *(2026-11-20, from the catalog's sidebar, which read "System",
then "Nord Dark", then "Sepia".)*

**Why:** The theme's name keeps changing, so the control never has the same label twice, and a
name like "Yin" or "Sepia" says nothing about what clicking it does. "Theme" names the control by
its job; the picker shows which theme is in use. One picker everywhere means every app gets the
previews, the search and the keys, and none copies theme code (haiku-3 copied it by hand and never
applied the saved theme on load).

**Do:** `<ThemeMenu {theme} />`, or its `trigger` snippet for a sidebar row
(`<SidebarItem {...props} icon="lucide:palette" label="Theme" />`). The current theme's name may
show inside the picker (the chosen card) or in a tooltip, not as the control's label. No
hand-written theme lists, segmented light/dark/system switchers or theme state.

**Checked by:** review: a theme control whose label is `theme.label` or a theme name, or a theme
list that isn't `ThemePicker`.

## 85. Undo and redo are keys, never buttons in a header

Undo and redo run from ⌘Z and ⇧⌘Z (and the command palette, and a ⋯ menu if the app has one),
never from buttons in a header, toolbar or title bar. *(2026-11-20, from the haiku-3
test app, which put Undo and Redo in its header, and the data views' toolbar, which had them too.)*

**Why:** they're the most reached-for keys in any editor, so a button adds nothing for people who
know them and spends header room that the view's own controls need. Two grayed arrows at rest
also read as broken. A toast after an undoable change ("Deleted 3 rows · Undo") is the one place a
visible Undo helps.

**Do:** register `edit.undo` and `edit.redo` as actions with their keys (`@parasolui/ui/actions`), so
the palette lists them; put them in the ⋯ menu where there is one; offer Undo in the toast after a
destructive change.

**Checked by:** review: an undo or redo icon button in a header or toolbar is moved to the keys.

## 86. Long lists draw only the rows near the screen

A list, table or feed that can grow past a screenful (150 rows is the line) draws only the rows on
the screen and a little past it, with spacers above and below for the rest, so the scrollbar,
keys and selection behave as if every row were there. *(2026-11-20: the
views over 1,000 artworks drew 63,000 elements and took 2–3.4s to open.)*

**Why:** every drawn row costs style, layout and memory whether anyone sees it or not, so a view
that draws everything opens slowly and grows slower with every row the data gains. Drawing a
window keeps opening, scrolling and every change the same speed at 100 rows or 10,000. Short lists
still draw every row, so find-in-page and plain DOM work where they matter most.

**Do:** use the data views (`ViewHost`), whose table, list, gallery (by lines of cards) and board
(each column on its own) draw a window on their own, as long as the view scrolls inside its pane:
every flex column between the `DesktopShell` and the view needs `min-height: 0` (Tailwind `min-h-0`),
or the view grows to the whole list and can't scroll (the window clamps what it draws and warns in
dev). For a
list of your own, `RowWindow` from `@parasolui/views`: give it the items with keys and an estimated
height, put `win.scroller` on the scrolling element, `win.body` where the rows start, draw
`win.visible` between two gaps (`win.range.top`, `win.range.bottom`) and `win.measure(key)` on
each row. Keyboard moves call `win.reveal(key, find)` so the focused row is drawn before it
scrolls into view; a row being typed into is pinned so its editor survives scrolling.

**Checked by:** `apps/catalog/tests/perf.spec.ts` (first load and every change at 1,000 rows, within
budget), which runs nightly; review: an `{#each}` over data that can grow to hundreds of rows
without a window.

## 87. The focus ring follows the keyboard, never the pointer

The focus ring (rule 24) shows only while the keyboard is moving focus: after Tab, an arrow,
Home/End, Page Up/Down, Enter, Space, Esc or F6. A row a menu focuses because the pointer rests on
it, or anything a script focuses after a click, draws no ring; the row's own highlight shows where
the pointer is. The next moving key brings the ring back. *(2026-11-20, from the data
views' row menu: "Edit property" drew the ring while the mouse hovered it.)*

**Why:** a menu moves focus to the row under the pointer, and Chrome counts that as
`:focus-visible` once a key has been pressed, so mouse users saw the keyboard ring jump from row to
row on top of the highlight. Two marks for one row reads as a bug, and the ring means "the keyboard
is here", which wasn't true.

**Do:** nothing per part. `installFocusFit` (DesktopShell, and the kit's menus in a page without
one) keeps `data-focus-source` on `<html>`: `keyboard` after a moving key, `pointer` after a press
or the pointer resting on a menu row or option, and `app.css` hides the ring while it says
`pointer`. A hand-built list that focuses rows under the pointer marks them `role="option"` or a
menu item role so it's covered; never draw a ring on `:hover`.

**Checked by:** `packages/ui/src/focus-fit.test.ts` (`data-focus-source` is keyboard after a Tab and
pointer after a press) and `packages/ui/src/focus-source-css.test.ts` (each rule keyed on it names
what it can match); review: a ring on a hovered row or a `:hover` outline is the bug this rule names.

## 88. A grip is a narrow pill a line tall

A drag grip (a block's, a row's) is 16 × 22 px: two columns of three 2 px dots (an 8 × 14 icon) in
a pill with the icon-button hover tint, 4 px from what it moves, level with its first line. Never a
square icon button with padding around a 14 px icon. *(2026-11-20, from the page editor's
block grip and the table's row grip, whose padding read too big; tuned in the extension's
content editor.)*

**Why:** a grip sits in the margin beside content and shows on hover, so a wide square crowds the
text, pushes into the gutter (it was clipped in the item pane) and looks heavier than what it
moves. A narrow pill the height of a line lines up with the text and still gives a 16 px wide
target in the direction you grab it.

A finger has no hover, so a touch screen shows no block grip: holding a block lifts it, dragging then
moves it, and letting go opens its menu. What the grip's menu does is also in the keyboard toolbar
(Block options), so no action needs the hold.

**Do:** the page editor's grip (`blockHandles.ts`, `.pm-grip`) and the table's row grip
(`RowGutter.svelte`) are the reference; copy their size and the dots icon.

**Checked by:** review.

## 89. A click outside an open popup only closes it; a click away from typed text also acts

While a popup is open (a popover, a combobox's list, a toolbar panel, a choice or date list), the
first press outside it closes it and does nothing else: it doesn't select the row under it, press
the button, start a drag or open the next editor. The next press is an ordinary one. Menus already
work this way. Text typed in place (a table cell's value, a row's name, a rename) is different: a
press outside keeps what was typed and goes on to what it landed on, so one click on another row,
a sidebar item or a button does that at once. *(2026-11-20, from the data views: a click away from
a choice list also ticked or selected what it landed on. 2026-12-18: the first click after naming
a new row was spent on ending the name.)*

**Why:** the press that ends a popup is aimed at leaving it, not at what happens to be under the
pointer. When it also acts, a click away from a choice list ticks a row, starts a drag or opens a
second editor, and the user has to undo something they never meant. Notion, Linear and Figma all
spend that first press on closing. Typed text has nothing to undo: Google Sheets and Notion keep it
and let the click through, and a click that only ends the typing reads as a missed click.

**Do:** put the kit's `clickAway(onAway)` (`@parasolui/ui/pointer`) on the element that's open; it
takes the press (and its click), calls `onAway`, and stacks, so a list opened from a popover closes
first. On a field of typed text use `clickAway(onAway, { through: true })`: it keeps the text and
the press goes on (to the popover the field sits in, if one is open, which takes it as usual). The
kit's Popover content and Combobox list, the data views' choice and date editors and the page
editor's link field take the press; InlineEdit and the data views' text, number and rich-text
editors let it through. A press inside another layer above the page (a menu or list the element
opened, a toast, anything marked `data-parasol-click-through`) is that layer's own.

**Checked by:** `packages/ui/src/click-away.test.ts`, and `apps/catalog/tests/table.spec.ts` (a
click away from an open toolbar panel only closes it; a click away from a new row's name keeps the
name and runs the click), which runs on main and on a pull request labeled `full-e2e`.

## 90. Pane bars are one height, so their lines run straight

Panes side by side (the sidebar, a list, the page open beside it, a detail pane) have top bars of
the same height, `calc(var(--parasol-control-h-md) + var(--parasol-inset))`, so the line under them is one
straight line across the window, at every density. A bar is that height exactly (`height`, not a
`min-height` that a taller control can stretch). *(2026-11-20, from the catalog's Tasks: the
open task's bar was 4 px shorter than the list's toolbar beside it.)*

Bottom bars too: a pane's footer (a row of small buttons) and a status bar beside it are one
height, `--parasol-pane-foot-h` (`calc(var(--parasol-control-h-sm) + var(--parasol-inset))`), so their top
lines run straight. The top bars' height is `--parasol-pane-head-h`. *(2026-11-22: the navigator's footer and the writing pane's status bar were different heights.)*

**Why:** the bars' bottom edges read as one rule across the app; a step of a few pixels between
panes looks like a mistake and makes the panes look unrelated. Bars built with their own height
(a `space-10`, a padding) drift apart as soon as the density or a control changes.

**Do:** use the kit's pane heads (Sidebar, ListHeader, DetailPanel, PageHeader, the view toolbar,
ItemPage's bar), which all use that height, and PaneFoot for a bottom bar (the data views'
status bar and DetailPanel's footer use its height). A hand-built bar sets `height` (never a
`min-height` or padding round its contents) to `var(--parasol-pane-head-h)` or
`var(--parasol-pane-foot-h)`, and a hand-built top marks itself `data-pane-head` so the test finds it.

**Checked by:** `apps/catalog/tests/pane-heads.spec.ts`, which opens the catalog's paned pages and
fails when the top bars' bottoms differ (and PaneFoot's example, when the bottom bars' tops do) and
runs on main and on a pull request labeled `full-e2e`, and parasol-check's `pane-bar-height`,
which warns (never failing a run) on a bar that sets its own height, a min-height, or is sized by
its padding.

## 91. An empty view offers its first row in place

A data view with no rows that can add one shows an "Add row" row (a card in a gallery) where the
first row will go, not a "No rows yet" message above a separate New row button. Once there's a
row, the usual "New row" sits under the rows. A view that is empty because of its filter or search
still says so, with a way to clear it, and shows nothing else: one message at a time. While a
search matches nothing the New row is away too: a new row wouldn't match either. An app's own
empty state goes above "Add row" (ViewHost's `empty`), not over the view. *(2026-11-20, from the catalog's empty Projects
page.)*

**Why:** an empty message and a button below it say the same thing twice and put the action out
of place. A row-shaped Add row shows where the row will appear and is the one thing to do.

**Do:** nothing per app: the table, list and gallery read `vm.empty` (no rows and the source can
add) and draw it. An app's own empty state (a picture, a first-run hint) goes above the view, not
in place of Add row.

**Checked by:** `apps/catalog/tests/pages.spec.ts` (an empty view shows Add row and no empty
message), which runs on main and on a pull request labeled `full-e2e`.

## 92. No text below the floor

No text anywhere, in the kit or an app, is smaller than 12px: the type scale's smallest step
(caption, `--parasol-type-min`). A count in a status bar, a section label in caps, a badge, a chart's
axis, a hint under a field: all 12 or larger. Caption moved from 11 to 12 to become the floor.
*(2026-11-20, from a model-built test app: models kept picking type that was too small, the
"649 rows" count and the caps section labels.)*

**Why:** small type is the easy way to make something look quiet, and below 12 it stops being
readable at a glance on a laptop screen. Quiet comes from color (`text-muted-foreground`), weight
and place instead.

**Do:** use `text-caption` / `--parasol-type-caption` or a larger step. Never `text-[10px]`,
`font-size: 0.625rem`, `calc(var(--parasol-type-caption) * 0.8)`, `x-small`, an SVG `font-size="9"` or
a size token below 12. A real exception (a dense chart legend drawn at print size, say) takes a
`small-text-ok: <reason>` comment on the line or within the three lines above it.

**Enforced by:** `parasol-check` (`min-text-size`), in any repo.

## 93. Switching never moves the switcher

Choosing a tab, a segmented option or a view layout changes what's shown under it, never where the
switcher itself sits. Every option keeps its place, to the pixel, whichever one is chosen: a tab's
body that is drawn by a different container (inside the page's column on one tab, below it on
another) uses the same edges, and nothing above the switcher changes height when it switches.
*(2026-11-20, from a catalog project page: choosing Notes moved Tasks and Notes 4 px to the
right, because the Tasks tab drew them in the project page's own column, padded 20 px, and Notes
in the item page's column, padded 24 px.)*

**Why:** the pointer is on the switcher when it's used. If the options jump, the next click lands
on the wrong one, and a shift of a few pixels reads as something broken even when nobody misclicks.

**Do:** draw the switcher in one place for every option, or, when a host draws it in two places,
take both from one source: ItemPage gives its column as `--dv-column-max` and `--dv-column-pad`
for a host's tabs and tab bodies. Keep what sits above a switcher the same size on every option
(no content above it that only one option shows). Widths of the options themselves don't change
with the choice (no bold-on-select that widens a label, no count that appears only when chosen).

**Checked by:** `apps/catalog/tests/tabs-stay.spec.ts` (on main and on a pull request labeled
`full-e2e`), which clicks every option of every switcher on the catalog's
project page, data views, SegmentedControl and Tabs and fails if any option moves, and switches a
project page's tabs scrolled part way and all the way past its properties. *(The old gap, tall
properties moving a project's tabs down on Notes, closed 2026-11-20: ItemPage is now one scroll,
foldable properties then a host's body at least a pane tall on every tab, so switching keeps the
scroll.)*

## 94. An on/off command is named for what it will do now

A command that turns something on or off, shows or hides it, or opens or closes it is named for
what pressing it will do right now: "Hide captions" while captions show, "Show captions" while
they don't. Never "Toggle captions", "Captions on or off" or "Show or hide captions" in a name a
person reads (a menu row, a tooltip, the command palette, a button). *(2026-11-13, from
an app's command bar: a verb hint on the highlighted row, "Turn off ↵", was turned down
in favor of names that adjust.)*

**Why:** a name that covers both states makes the reader work out the current state first, and
"toggle" tells them nothing about what will happen. A name for the next step answers it at once.

**Do:** give the action a `labelNow` beside its `label` (`@parasolui/ui/actions`): `label` is the name
that covers both states, kept for docs and a registry viewer; `labelNow()` returns the name for
now; menus, tooltips and the palette read `labelOf(action)`, and the palette still finds the row by
either state's words. Wording: Show / Hide for things you see (captions, divider lines, a pane),
Turn on / Turn off for modes (auto layout, depth of field), Expand / Collapse for the sidebar,
Replace / Add for something that may or may not be there ("Replace the image", "Add an image").
A Switch in a settings row is the exception: its label names the setting and the thumb shows the
state.

**Enforced by:** `parasol-check` (`label-now`, which warns and never fails a run).

## 95. The window never scrolls; only panes do

A web app's page itself never scrolls: not down, not sideways, and it never bounces past its edges
(iOS rubber-banding, pull to refresh, swipe back). Only the panes inside it scroll. Nothing pokes
past the window's edge either: a closed pane's resize grip lies over the main area, not outside
the window. *(2026-11-13, from an app built on the kit: a closed dock's 8 px grip poked 4 px past
the window's edge, a horizontal scrollbar appeared, the full-height layout then overflowed by the
scrollbar's height, and the whole app scrolled both ways.)*

**Why:** an app that fills the window has nothing below it to scroll to. When the page scrolls
anyway, the sidebar and the bars slide away with it, and a stray scrollbar steals room from every
pane. A rubber-band on a trackpad makes the whole app wobble like a web page.

**Do:** use DesktopShell with `fill="window"`: while it is mounted it sets `overflow: hidden`,
`overscroll-behavior: none` and `height: 100%` on html and body. The app's root stylesheet says the
same (`html, body { height: 100%; overflow: hidden; overscroll-behavior: none }`), so the first
paint is right too. A pane that scrolls stops dead at its ends: `overscroll-behavior: none` on the
axis it scrolls (`contain` still stretches on iOS). DockPane keeps its grip inside the window when shut. A document page meant to
scroll (a docs site) is not an app root; it says so with a `root-ok: <reason>` comment.

**Enforced by:** `parasol-check` (`locked-root`, which warns and never fails a run), in any repo: a
root stylesheet that makes html or body fill the window without `overflow: hidden` and
`overscroll-behavior: none`. And `scroll-bounce`, which warns too: a rule with `overflow: auto` or
`scroll` that sets no `overscroll-behavior`, or `contain`.

## 96. A double-click opens a picture large, unless the picture stands for a row

A double-click on a picture that is the thing itself opens it in the lightbox: a picture in an
image property (a table cell, a page's property list, a picture slot), a page's header image
(ItemPage's, a DetailPanel hero) and a picture block in the page editor. A double-click on a
gallery card, a board card or a list row opens its page, picture included, and never the
lightbox: there the picture only stands for the row. A single click never opens the lightbox; it
does what a click does on any other value (selects it, or edits it). Under a finger, a tap on a
picture in a page opens it: there is no pointer to select it with first, and holding it opens its
menu. *(2026-11-21,
from a model-built test app: a hero opened on a click, a picture slot on a click, a table cell on a
double-click, and a DetailPanel hero or an editor picture not at all.)*

**Why:** one gesture should mean one thing everywhere. A double-click already means "open this"
on a row, so on a picture it opens that picture when the picture is what you're looking at, and
the row when the picture is only the row's face. A click stays free to select, so nobody opens a
full-window overlay by accident.

**Do:** put `{@attach lightbox()}` (`@parasolui/ui/lightbox`) on the picture, or pass `lightbox` to
`Media` or the views' `CellValue`. It adds the double-click, the zoom-in pointer and the tooltip
"Double-click to open it large", and ↵ or Space opens it when the picture takes focus. Never add
it to a card's, a list row's or a gallery's picture, and never stop a double-click there.

## 97. A delete says what it deleted and offers Undo

Deleting a thing (rows from the keyboard, the row menu or the bulk bar; a page from its menu)
shows a toast naming what went ("Deleted 3 rows", "Deleted Wheat Field with Cypresses") with Undo, and Undo brings
it back exactly as it was: the same place, the same values, the same page body. No confirm dialog
stands in front of a delete that can be undone; the toast replaces it. *(2026-11-21:
Notion's Delete on a selected row deletes it and shows a toast with Undo.)*

**Why:** a confirm asks every time for the one time in a hundred you didn't mean it, and people
learn to press through it. Deleting at once and offering Undo is faster when you meant it and
safer when you didn't, because the way back is right there and says what it brings back.

**Do:**

- Show it with the kit toaster: `toaster.show({ status: 'success', title: 'Deleted 3 rows',
  action: { label: 'Undo', undo: true, onClick: restore } })`. Rule 19 covers the toast's Undo from
  the keyboard: ⌘Z runs it (a `<Toaster undoKey>`), ⌥T or F8 reaches it.
- Name what went: one thing by its name ("Deleted Wheat Field with Cypresses"), several by count ("Deleted 3
  rows").
- Undo puts it back where it was, with everything it held. When a newer change means Undo would no
  longer undo the delete, the toast goes.
- Clearing a value is an edit, not a delete: no toast; ⌘Z undoes it.
- A delete is final once its toast has closed, unless the history of where it was made still holds
  it: a data view, a page's editor and a `CommandStack` undo it with ⌘Z for as long as it's in their
  history. For any other delete, remove the thing for good (the file, the row on a server) only when
  the toast has closed (`onDismiss`), and after that ⌘Z does nothing there: it never undoes an older
  change somewhere out of sight.
- A delete that truly can't be undone keeps its confirm (rule 18: ⌘↵ only).
- In the data views (`@parasolui/views`) every delete does this already: `vm.removeRows` (rows) and
  `deleteView` (a saved view) show the toast in ViewHost's `toaster` (the app's), or in the view's own
  when the app passes none. With a source that has a trash (`restoreRows`), the toast stays after a
  newer change, and its Undo brings the rows back from there.

**Enforced by:** `apps/catalog/tests/views-keyboard.spec.ts` (Delete on selected rows, the row
menu's Delete, the bulk bar's Delete and a page's Delete each show the toast, and Undo restores; it
runs on main and on a pull request labeled `full-e2e`) and review: a confirm in front of an undoable
delete, or a silent delete, is the bug this rule names.

## 98. A page has a page's room

A page (a row opened beside its view or as the whole view, a task, a note) is laid out like a
Notion page, not like a panel of settings:

- **Sides:** the column's room at each side grows with the pane, a tenth of its width, at least 24
  and at most 96 (`clamp(24px, 10cqi, 96px)`), so a 640px side pane has about 64. On a phone (under
  720px) it's 24 at any width.
- **Title:** the page's biggest text, 700: 30 beside a view, 40 as the whole view. 32 above it.
- **Properties:** the fold heading is body size on a row-high target (28), not a caption. Each
  property is a row tall (32 on the desktop) with 2 between rows, so the list reads as Notion's 34.
- **Body:** 24 under the properties' rule; the text is 16 on a 26 line, blocks 10 apart, a list's
  rows 2 apart.
- **Headings:** room above by level, 40 for Heading 1, 32 for Heading 2, 24 for Heading 3, and 6
  under, so a heading starts its section and holds the text below it. A heading straight after
  another keeps its own room.

*(2026-11-22, beside a Notion side peek of the same page: "everything just feels a
little small and cramped": the Properties toggle, the spacing between properties and between
blocks, the room at the sides.)*

**Why:** a page is read, a panel is scanned. Room at the sides keeps lines to a readable length and
lets the title and blocks breathe; space above a heading by its level shows the outline at a
glance. Sized like a settings panel, the page's 16px text looks oversized against 13px chrome
around it, and everything feels cramped at once.

**Do:** use ItemPage (`@parasolui/views`) and the page editor (`@parasolui/editor`), which hold these
measures. A host drawing more of the page (tabs under the properties, a tab's own body) uses
`--dv-column-pad` and `--dv-column-max` so its edges match. Don't add your own padding inside the
column, or shrink the page's type to match the chrome.

**Enforced by:** `apps/catalog/tests/typography.spec.ts` (title, Properties fold, property row
height, side room, block and heading spacing on a task's page; it runs on main and on a pull
request labeled `full-e2e`) and `packages/tokens/build/density.test.ts`.

## 99. A control you click is at least 24px tall

Anything a pointer is meant to hit (a button, a row's hover button such as Open, a fold heading, a
chip that opens something) is at least 24 by 24, WCAG 2.5.8's minimum. A hover button over a row
is 24 tall with a 14 icon and 8 at each side. A smaller look is fine if its hit area isn't: pad it
out or give it an invisible `::before` that is.

*(2026-11-22: the table's Open button was 20 tall with a 12 icon and hard to click.)*

**Why:** the size you can see is the size people aim for. A 20px button in a 32px row is missed
often enough to feel broken, and a miss there selects the cell under it instead.

**Do:** `size="sm"` or larger for kit Buttons you click; `size="xs"` only with `h-6` or a padded hit
area. Don't shrink a hover button to fit over text: let it cover the text's end, with a solid face.
A sidebar row's ⋯ is the exception: it sits on the row with no face, and the label ends in an
ellipsis before it (Notion's sidebar; 2026-12-07: a face read as a second box).

**Enforced by:** `apps/catalog/tests/typography.spec.ts` (the Open button and the Properties fold are
at least 24 tall), which runs on main and on a pull request labeled `full-e2e`, and review.

## 100. Saved views live in the sidebar; the toolbar's tabs switch among them, or name the one you're in

In a Notion-style app, a source's saved views (All features, By area, Board) are listed once in the
sidebar under the source, and the view toolbar's tabs are those same views, so you switch from
either place to the same thing. A view's layout (table, list, gallery, board) is a setting of the
view, changed in its settings (Layout), never a second row of Table / List / Gallery / Board tabs
beside the views. *(2026-11-22, from a model-built test app: haiku-4 put the four layouts in the
sidebar and again in the toolbar's tabs.)*

**Why:** two switchers for one choice leave you asking which one you're in and what the other one
does. Notion's model is the one people know: a view is a name you saved with its layout, filters
and sorts; you pick a view, and you change a view's layout inside it.

**Do:**

- Give ViewHost the source's saved views; its toolbar tabs list them by name, the current one
  selected, with + to add a view.
- An app whose sidebar lists every source's views (a CMS: Posts and Pages, each with All, Drafts,
  Published) passes `tabs={false}`: no tabs and no + in the toolbar, only the current view's icon
  and name, which opens the view's menu; the sidebar adds views. *(2026-12-03, from
  a CMS built on the kit: the same views in the sidebar and again as tabs read as clutter.)*
- List the same views in the sidebar under the source (SidebarSection). Picking one in either place
  selects it in both.
- Change a view's layout in the view's settings (Layout, with the layouts' icons), as Notion's
  view settings do; the view's menu has Rename, Duplicate, Duplicate as (a copy with the same
  filters and sorts in another layout, named after it) and Delete, not the layouts. *(2026-12-08:
  layouts in the menu read as a quick toggle.)*
- The view's menu opens from its own tab, as Notion's does: a click on the view you're in (Enter or
  Space on it), or a right-click on any tab. A click on another view only switches to it. No ⌄
  button beside the tabs. In the bar's narrowest form one button (the view's icon and a ⌄) stands
  for the tabs: its menu lists every view, then the view's own items.
  *(2026-12-08.)*
- The toolbar has Filter and Sort buttons, not Properties or Group: those two are in the view's
  settings, with Layout. *(2026-12-08.)*
- Each layout of a view keeps its own setup: the properties it shows and their order, its cards,
  its grouping. Switch a table to a gallery and back and the table is as it was. Filters and sorts
  are the view's in every layout.
- Never list the layouts themselves as tabs or sidebar rows beside the views.
- + names a new view after its layout ("Board", "Board 2"), and from then on that's the view's
  name like any other: it stays when the layout changes, and only the view's icon follows the
  layout. *(2026-12-08: renaming "Board" to "Table" on a switch lost the name people
  knew the view by. It replaces the 2026-11-22 rule that such a name follows the layout.)*

**Enforced by:** review. Nothing in this repo checks it.

### How the rules are enforced

- **While editing** (Claude Code): `packages/checks/hooks/claude-edit.mjs`, added to a repo's
  `.claude/settings.json` as a PostToolUse hook, checks the edited file against its HEAD version
  after each Edit/Write and, when the edit adds a violation, shows it and its fix to the agent at
  once. By hand: `parasol-check --files <paths…>` or `--changed <ref>`.
- **In CI:** every pull request runs `npm run check:design`, which fails on a finding the baseline
  doesn't hold, and `parasol-check --changed` marks findings on the lines the pull request changed.
- **Baselines only go down.** `parasol-check --update-baseline` lowers counts and drops fixed
  files; it never raises one. `--allow-raise` exists for a deliberate, approved exception.

## 101. Every control in a bar is the same height

A bar (a toolbar, a pane's top bar, a page header's row of actions) gives all its controls one
height: icon buttons, tabs, a view's menu chevron, the search field, a dropdown trigger. Their hover
and selected fills then line up as one row of equal boxes, and the bar has the same room above and
below each. The bar sets the height once, as `--parasol-bar-control-h`; SegmentedControl's options and
SearchField read it. The view toolbar's is 28, its icon buttons' size.

In a crowded bar, search is the magnifier until it's used (`<SearchField collapsible>`): a click,
or `/`, eases it open to a bare field with the caret in it, no box; empty, it closes again when
focus leaves or on Esc.

*(2026-11-21: in the view toolbar the selected view tab was 32 tall beside a 28 chevron,
and the search field was 36 with almost no room above and below. Search as a magnifier that
eases open to a bare field came from Notion's view bar.)*

**Why:** a hover fill shows a control's box. When the boxes differ, the bar looks unaligned even
though every control is centered, and a tall field crowds the bar's edges.

**Do:** set `--parasol-bar-control-h` on the bar and use kit controls that read it; give any custom
control `height: var(--parasol-bar-control-h)`. Don't mix a `size="sm"` button with a default one, or a
field at its standalone height, in one bar.

**Enforced by:** `apps/catalog/tests/typography.spec.ts` (every control in the view toolbar is one
height, with even room above and below), which runs on main and on a pull request labeled
`full-e2e`, and review.

## 102. Every pop-up list is the kit's menu, keys and look

A list that opens over the page and is driven by keys (a `/` block menu, an `@` mention list, a
command list, an autocomplete) is the kit's menu: the `menuSurfaceClass` surface with
`data-slot` and `data-parasol-menu` (the menu tokens need both), `menuItemClass` rows, and the active row marked with `data-highlighted`, so its
highlight is the one every menu in the app draws (`--parasol-menu-highlight`). It opens with the first
row active; ↑ ↓ move it and wrap; ↵ (and Tab) picks it; Esc closes the menu and nothing else; a long
list scrolls the active row into view. It closes as soon as the field it serves loses focus, even
when focus leaves without a blur (its pane went inert or hidden).

*(2026-11-21, from the haiku-6 build of a test app: in the Journal's notes the `/` menu showed no
highlighted row and the arrow keys didn't move one. The menu had outlived its page: the page closed,
the browser dropped the editor's focus without a blur, and the menu stayed up while the keys went to
the list behind it. It also drew its own rows, a hand-picked `bg-muted` fill, padding and corners,
unlike every other menu.)*

**Why:** a menu's highlight is the only sign of where ↵ goes, so it must be the same in every menu
and follow the theme's menu colors. A menu that outlives its field shows a highlight the keys no
longer move.

**Do:** build a pop-up list from DropdownMenu, Select or Combobox; when the caret has to stay in a
field (an editor's `/` menu), use the menu classes from `@parasolui/ui/overlay` and
move `data-highlighted`. Don't pick the active row's fill by hand (`i === at ? 'bg-muted' : ''`).

**Enforced by:** parasol-check `own-menu-row`, and `apps/catalog/tests/editor.spec.ts` (the `/`
menu's keys, look, Esc and closing when its editor goes inert), which runs on main and on a pull
request labeled `full-e2e`.

## 103. The row you opened stays where you clicked it

When a page opens beside a view, the view narrows. A gallery drops to fewer columns and a list's
rows wrap onto more lines, so everything below the top moves. The row you opened (else the selected
row, else the one you last pressed) stays at the height it was in the view, through every frame of
the pane's ease, and so does it when the page closes and the view widens again. The browser's own
scroll anchoring keeps the *top* row still instead, which pushes the row you clicked down from under
the pointer, sometimes off the screen.

*(2026-11-22: "Gallery and List re-flow when a page is opened, which pushes the clicked page
down from the click point - sometimes so far that it's off-screen.")*

**Why:** you opened that row because you were looking at it. If it jumps, you lose your place in
the view just as its page appears, and the highlight that ties the two together is somewhere else
on the screen, or nowhere.

**Do:** a layout whose rows move when its width changes attaches `keepInPlace` from
`@parasolui/views` to its scroller, with the opened row's id, a `find` for its element and,
if it's windowed, `reveal`. Gallery and List do. A layout of fixed-height rows (Table) or fixed-width
columns (Board) doesn't reflow and needs nothing.

**Enforced by:** `apps/catalog/tests/view-host.spec.ts` (opening a low gallery card and a low,
wrapping list row leaves each within 3px of where it was), which runs on main and on a pull request
labeled `full-e2e`.

## 104. Switching views keeps the open page

With a row's page open beside a view, picking another view (a tab, the sidebar, "N more") leaves
the page open, beside the new view, at the same address. Only closing it (×, Esc, Back) closes it.
*(2026-11-22: "This would be akin to if you were navigating around your email program and
you went to a different folder or you went to the outbox, it would close the current email.")*

**Why:** the page is what you're working on; the view is how you're looking for the next thing.
Changing how you look shouldn't throw away what you're reading or writing.

**Do:** nothing per app: ViewHost carries the open row into the new view's model, and its address
moves with it (`#/views/<view>/<row>`). An app whose view address names the view keeps the row on
the end when it rewrites the address.

**Enforced by:** `apps/catalog/tests/view-tabs.spec.ts`, which runs on main and on a pull request
labeled `full-e2e`.

## 105. A tab picked from "N more" takes the last tab's place

When a bar of tabs has no room for all of them, the last ones fold into an "N more" menu. Picking
one there makes it a tab, selected, in the last visible tab's place, and that tab goes into the
menu. The tabs before it don't move. The tab bar always shows where you are. *(2026-11-22,
from haiku-8.)*

**Why:** a selected tab is how the bar says which view you're in. If the pick stays in the menu,
no tab is selected, or worse, another one still looks selected.

**Do:** ViewTabs does it for the views' tabs: the toolbar folds tabs before any other step (rule
58), the current view always has a tab, and a swapped-in tab keeps its place while you pick others.
Any other overflowing tab bar does the same.

**Enforced by:** `apps/catalog/tests/view-tabs.spec.ts`, which runs on main and on a pull request
labeled `full-e2e`.

## 106. Panes that meet share one line

Where two panes meet there is one 1px line between them, never two side by side. The kit draws
it: the start pane's edge (a Sidebar's, a start DockPane's), or the container's divider
(SplitPane's). A pane inside another never draws its own edge against its neighbor. *(2026-11-22.)*

**Why:** two hairlines touching read as one thick, darker line, so that seam looks heavier than
every other seam in the window, and the eye catches on it.

**Do:** leave pane edges to the kit. A Sidebar that fills a start DockPane or a SplitPane's start
pane drops its own edge and takes the pane's width. Columns of your own inside one pane (a
docs column beside a Sidebar) draw no edge on the side a kit part already draws one.

**Enforced by:** `apps/catalog/tests/pane-lines.spec.ts`, which runs on main and on a pull request
labeled `full-e2e`, and an app's own screenshot run can warn on any double line in its shots with
`doubleLines` (`@parasolui/checks/pane-lines`).

## 107. UI text is never selectable

Chrome (headings, labels, buttons, rows, bars, menus, tabs) can't be selected: a drag across it
highlights nothing. Content stays selectable: text fields, editors, prose, code. A read-only value
the user may want to copy is selectable by opt-in. *(2026-11-22:
the Collections heading could be selected.)*

**Why:** chrome that highlights like a document makes a desktop app look like a web page, and a
missed drag or a double-click on a row paints its words blue.

**Do:** the kit's base CSS makes `.parasol-desktop` `user-select: none` and turns it back on for
inputs, editable text, ProseMirror, `.parasol-prose`, `pre`, `code` and `[data-selectable]`. Don't turn
it back on for chrome; mark a value worth copying `data-selectable`, in its own element.

**Enforced by:** parasol-check's `ui-text-selectable`, which warns (never failing a run) on app CSS
(`user-select: text`, `all` or `auto`) or a `select-text` class that turns selection back on for
chrome, and `apps/catalog/tests/ui-text.spec.ts`, which runs on main and on a pull request labeled
`full-e2e`. A real exception takes a `select-ok: <reason>` comment.

## 108. A growing field shows its scrollbar only once it's full

A text field that grows with its text (a chat composer, a note field) never shows a scrollbar while
it can still grow. The scrollbar appears only when the text runs past the field's tallest size.
*(2026-11-22, from the chat demo: the composer showed an inner scrollbar on two lines.)*

**Why:** a scrollbar says "there's more than you can see". In a field that is still growing there
isn't, so it is noise, and on some systems it also eats the line's width and rewraps the text.

**Do:** use the kit's growing fields (ChatComposer). A field of your own keeps `overflow-y: hidden`
and turns on `auto` only when `scrollHeight` passes its most height (ChatComposer marks that
`data-full`).

**Enforced by:** `apps/catalog/tests/chat.spec.ts` (the composer's overflow, short and past its
lines), which runs on main and on a pull request labeled `full-e2e`.

## 109. A code block has a hover bar and starts expanded

Every code block shows a bar on hover with Copy, Wrap/Unwrap lines and, when it's tall,
Collapse/Expand. It starts expanded unless the app sets it collapsed; collapsed, it shows its first
lines, a fade and "Show all N lines". *(2026-11-22, from the extension's code blocks.)*

**Why:** copying code is the most common thing done with it, long lines are easier to read either
wrapped or not depending on the code, and a long block shouldn't push the rest of the answer away
when the reader only wants the gist.

**Do:** use `CodeBlock` from `@parasolui/ui/code-block` (ChatMarkdown already does). Pass `collapsed` for
places that list many blocks; leave it off in a chat, where the code is the answer.

**Enforced by:** `apps/catalog/tests/chat.spec.ts` (copy, wrap, collapse and Show all), which runs
on main and on a pull request labeled `full-e2e`.

## 110. The sidebar's width can be dragged

An app's sidebar is resizable: dragging its edge sets the width, arrow keys nudge it, a double-click
puts it back, and the width is remembered. It still collapses and expands as before.
*(2026-11-22, from the chat demo.)*

**Why:** a sidebar's content (chat titles, file names) varies by app and by user; a fixed width
either wastes room or cuts names off.

**Do:** `Sidebar` is resizable by default; give it an `id` so the width is kept per app. Inside a
DockPane or SplitPane the pane's own grip does the job, and the Sidebar's is hidden.

**Enforced by:** `apps/catalog/tests/chat.spec.ts` (drag, keys and reset on the sidebar example),
which runs on main and on a pull request labeled `full-e2e`.

## 111. A thing has the name people already know

A control, option or message uses the name people know from other apps. Before naming something,
check what Notion, Google Sheets, Figma and macOS call it. If they agree, use their word. A new
name is only for something they don't have. *(2026-11-22, from the views' group order:
"Hand-placed" in place of Manual "reads to me as purposeful llm-text marking language", and
"Fewest first" in place of Low → High.)*

UI text is plain. Write "is", not "serves as". Leave out the words chatbots lean on (seamless,
leverage, empower, delve, "unlock your…"). A label says what the thing is; a message says what
happened and what to do about it. Leave out slogans and reassurances nobody asked for ("Every row
shows", "Nothing you type leaves this page", "One list, every view"): an empty filter panel says "No
filters". *(2026-12-29.)*

**Why:** a familiar name costs the reader nothing. A made-up one makes them stop and work out
which ordinary word it stands for, and wording that sounds generated makes the app feel generated.

**Do:** sort and order directions are A → Z / Z → A for text, Low → High / High → Low for numbers
and counts, and Old → New / New → Old for dates. A drag-to-order option is Manual. When a review
corrects a name, add the pair to `packages/checks/src/names.mjs` with the date, so the check
catches it from then on. For longer text (docs, help, empty states), Wikipedia's "Signs of AI
writing" lists the patterns to avoid: inflated importance, "not just X but Y", lists of three
added for rhythm, vague praise.

**Enforced by:** parasol-check's `label-standard`, which warns (never failing a run) on a name from
names.mjs, a slogan and a short list of chatbot words in any string or text in markup (comments are skipped).
A real exception takes a `name-ok: <reason>` comment.

## 112. UI text and docs are US English

Every word a person reads is spelled the US way: labels, tooltips, messages, aria labels, help
text, docs and the catalog. Color, not Colour; Center, Behavior, Favorite, Gray, Canceled,
Labeled, Catalog, Customize, Organize. *(2026-12-04: "Make Colour be Color … make a rule
that any spellings must be US.")*

**Why:** the apps are written for US English readers, as Notion, Figma and macOS are. A mix of the
two spellings in one menu ("Color" beside "Colour") reads as careless.

**Do:** write the US spelling. Change only what people read: an identifier, a stored key, a CSS
property or class, a token name, an API field, a file name or a URL keeps its spelling, so a word
that is both a key and a label changes only as the label. Quoted names and a person's own words
(their content) stay as written. The corrected labels are in `packages/checks/src/names.mjs`.

**Enforced by:** parasol-check's `us-spelling`, which warns (never failing a run) on the common
British spellings in strings
a person reads (words with a space, or one capitalized word) and in markup text, not in comments,
identifiers or a lone lower-case key. A real exception takes a `spelling-ok: <reason>` comment.

## 113. A text field is a comfortable height, never a thin one

A field a person types into (a text or password field, a search field, an API key, a number, and
the Select or Combobox trigger in the same form) defaults to the kit's medium control height,
`--parasol-control-h-md`: 32px at the compact and desktop densities, 36 at large. Never give a standalone
field `--parasol-control-h-sm` or `-xs`, or a height under 32px. Anything on the field's line (a
status badge such as "Not set", a Save button, a dropdown) is the field's height too, so the line
reads as one row of equal boxes. *(2026-12-05, from an app's Settings › Connectors: the
API key fields were 24px with a 20px "Not set" badge beside them. "Professional, polished apps
would not make text fields that thin.")*

**Why:** a field is a box you click into and read your own text in. At 24px the text nearly
touches the border, the caret and the focus ring crowd it, and the form looks like a mock-up.
The fields in Notion's and Linear's settings are 32–36px: tall enough to hit easily and to give
typed text room above and below. Figma's 24px fields live only in its dense inspector, where they
edit in place like a table cell.

**Do:** use the kit `Input`, `SearchField` or `Select.Trigger` at their default size and don't
set a height on them; if you must, `height: var(--parasol-control-h-md)` (or `-lg` for a page's main
search). Size the things beside a field to it: `height: var(--parasol-control-h-md)` on a Badge or
Button in that row. A field that edits in place inside a dense row (a table cell, a time code in
a caption list) matches its row instead, and says so with a `field-ok: <reason>` comment. A bar's
search field follows the bar (rule 101).

**On a touch screen** (`@media (pointer: coarse)`) the field is 44px tall and its text at least
16px: iOS zooms the page in when a smaller field takes focus and never zooms back out. The kit's
fields do both. A bare `<input>` or `<textarea>` takes the class `parasol-field-text`, which does
nothing with a mouse; one whose text is already bigger (a page's title) sets `--parasol-field-size`
to that size, and one typed in over its own text sets it to `1em`.

**Enforced by:** parasol-check's `field-height`, which warns (never failing a run) on a text field
(an `<input>`, `Input`, `SearchField`, `TimeField`, `NumberField`, `Select.Trigger`, `Combobox`, or
a class that one of them carries, or a selector named like a field) whose height is
`--parasol-control-h-sm` / `-xs`, a raw value under 32px, or a Tailwind `h-5` / `h-6` / `h-7`. A
real exception takes a `field-ok: <reason>` comment. Its `field-text-size` fails a run on a bare
`<input>` or `<textarea>` without `parasol-field-text`; a real exception takes a
`field-text-ok: <reason>` comment.

## 114. No line between a page's title and its text

A page (a row's page, a plain page) has no horizontal line under its title, under its properties
or under its tabs: the title, any property groups and properties, the tabs and the text follow
each other in one column, with the column's one gap between them. Lines in the text itself (a
divider block) stay. *(2026-12-07, from a review page of nitpicks: "No need
whatsoever for the horizontal divider between the title of the page and the content if the
properties have been moved to the sidebar. In fact, I don't think we need it at all.")*

**Why:** the title and the properties already read as the page's head; a full-width rule under
them cuts the page in two and, with the properties in the right pane, separates the title from
nothing. Notion's pages have no such line.

**Do instead:** let space do it. `ItemPage`'s text sits one column gap (`--parasol-space-5`) under
whatever is above it; `PageTabsBody`'s tabs mark the picked one with its fill, with no underline
under the row, and the Content tab's text starts the same gap under them.

## 115. A menu is as wide as its widest option

A menu or picker (DropdownMenu, ContextMenu, Select, Combobox, PanelPick) is as wide as its
widest row, never a fixed width that cuts a row short, and never narrower than its search
placeholder. It stops at 20rem (320px), or the window less 1rem when that's narrower, so no menu
gets very wide or runs off a small window (an extension's popup). The kit's own labels are short
enough to fit whole. Text the person wrote (a view's, property's, option's or page's name) ends in
"…" on one line at that width and shows whole in a tooltip, only while it's cut. *(2026-12-09,
issue #28: the Card preview picker cut "First image in page" to "First image in pa…" and its
placeholder "Find an image property" mid-word. The 20rem cap and the tooltip for long names follow
Notion's menus.)*

**Why:** a menu of fixed choices that cuts one off hides the very word that tells them apart, and
a cut placeholder reads as a bug. A menu as wide as a long name pushes off a narrow window, and
the name can be read whole in its tooltip.

A row that shows its current value ("Font Size  Medium", a submenu's trigger) takes the room of its
longest value, so the menu keeps one width whatever is picked, as a macOS menu does. *(2026-12-15:
the page's text menu grew and shrank as the font size changed.)*

**Do instead:** give a menu a minimum width (`min-w-56`) if it should not look thin, never `w-56`.
For a row with a value, stack every choice in the value's cell and hide all but the current one
(the text menu's `fit` snippet, `packages/ui/src/components/writing/text-menu.svelte`).
PanelPick has no width prop. The kit's menus grow to their content and cap at 20rem; the rare menu
whose rows must show long text whole (Image details) takes `wide`, which lets it grow to the
window, never its own `max-w-*`. Put user-created text in a row through `DropdownMenu.ItemText`
(`ContextMenu.ItemText`), with the row's own words in `before` and `after` so they touch the name:
`<DropdownMenu.ItemText before="Rename “" text={view.name} after="”" />`. It truncates and shows
the kit tooltip (700ms, then instant) only while cut, on hover or when the keys highlight the row;
Select's, Combobox's and PanelPick's own labels and a cut `Tag` already do. The Combobox also keeps room for its placeholder, and keeps its opening
width while you filter, so an end-aligned picker's left edge stays put. A note in a menu (a `<p>`
after the rows) wraps to the rows' width and never widens the menu. Keep kit labels and
placeholders short ("Find a property").

**Enforced by:** parasol-check's `menu-width` (a fixed `w-*` class, or a `max-w-*` without `wide`,
on a menu's list), and `apps/catalog/tests/menu-fit.spec.ts` (no row or placeholder in the Layout
settings' pickers is cut, no menu is wider than 20rem, and a long view name ends in "…" with its
tooltip; it runs on main and on a pull request labeled `full-e2e`). A real exception takes a
`width-ok: <reason>` comment.

## 116. Code says what is true, not how it got there

A fix states and enforces an invariant ("a group heading never covers the row below it"), not
the mistake it corrects. No code, comment, test name or UI text mentions the wrong value, the old
behavior, or an issue or PR number. A comment says a non-obvious why in one line; a longer block
is for a module's or an API's doc. *(2026-12-09, from a review of a two-line fix that shipped
with comments retelling the bug and its issue number.)*

**Why:** a comment that tells the story of a bug ("was 12px, now 10") is out of date the moment
it lands, and every reader pays for it. The history is kept where it belongs: the issue, the PR
and the commit message, which `git blame` reaches from any line.

**Do:** write what must stay true and why, in a line: "One row tall, so it never covers the row
below." Leave out "Fixes #32", "not 12", "used to be". Name the thing a reference points at
(the `delay-spinner` flourish, design rule 57) rather than a number that needs a lookup. Give a
number a name or read it from its source of truth (a size from the layout or the CSS) rather than
explain it. One form for references, everywhere: this repo's own issues and PRs never appear (bare
`#N`, `owner/repo#N` or a link); another project's issue, when code works around it, is linked in
full (`https://github.com/owner/repo/issues/N`).

**Enforced by:** the shared `agent-check` (the `agent-loop` plugin's CI step and edit hook, not
`parasol-check`): `comment-history` (error) flags an issue or PR number, a link to this repo's own
issues, "used to be", and "…, not <number>" beside a history word in a comment or test name;
`long-comment` and `css-size-in-js` (warnings on what a change adds) flag a new comment over
three lines and a px size in a script string. `agent-check explain <lint>` has the details and
the `<lint>-ok: <reason>` exceptions.
The edit hook shows the warnings after each edit, and CI annotates them on a pull request.

## 117. States read in order, in every theme

A row under the pointer is the quietest state, a pressed or open one a step stronger, and a selected
one the strongest, each a step from the page toward the ink (lighter in a dark theme); a solid hover fill (`--muted`) shows on the page; a secondary button's hover and
pressed fills each step further from the page than its resting fill (about 1.3:1 in light and dark);
in a dark theme a menu, popover or toast sits a step lighter than the page; and a dialog's scrim
(about 32% in light, 55% in dark) leaves the page behind readable. Each state's strength is a contrast band on
the page, set once in `packages/tokens/build/theme/states.ts`, and every theme is solved into it
(`--parasol-tint-hover`, `--parasol-tint-active`, `--parasol-opened-mix`, `--parasol-selected-mix`).
*(2026-12-13, from a visual audit against Linear, Notion, Klaviyo and Plain: their row hover is
about 1.05–1.10:1 on the page in light and their selected row 1.12–1.20:1.)*

**Why:** a hover as strong as a selection, or an open row weaker than the hovered one, makes the
pointer look like the selection. A selected row that shouts pulls the eye from the content. A dark
menu the color of the page floats only by its hairline. A dark button at twice the contrast of a
light one is the loudest thing on screen, and a pressed fill that steps back toward the page reads
as the button letting go. A scrim that blacks out the page takes away the context the dialog is
about.

**Do instead:** paint states with these tokens, never a fixed `color-mix()` share in a component.
To change how strong a state is, change its band in `states.ts` and run `npm run tokens`; a
hand-made theme sets its own values and must pass the checks.

**Enforced by:** the token checks `states` and `layers` (`npm run catalog -- check`, in
`check:design`), in all 35 themes.

## 118. Text tiers and status colors stay apart, in every theme

Neighboring text tiers (strong, body, muted, subtle, disabled) keep at least 1.1 times the
contrast of the tier under them, so two never paint the same gray. Placeholder text sits a tier
under the muted text, so an empty field never looks filled. Colored text (links and status) sits a
tier under the body text, and in a dark theme at most 8:1 on the page, so it reads as color and not
as near-white. Error, warning, success and
info text keep their hues at least 30° apart (OKLCH), so a notice's tone reads without its icon:
warning is an amber, not an orange next to the red, and info has its own hue, not the accent.
*(2026-12-13, from the same audit: Everforest Light's body and muted text were the same color,
and in a dozen themes info matched the accent and with it success or error. Dark's success text
was 13.3:1, brighter than its body text, and Everforest Dark's placeholder was brighter than its
body text.)*

**Why:** a tier that matches its neighbor loses the hierarchy it exists for; a warning that reads
as an error, or an info notice that reads as success, says the wrong thing.

**Do instead:** use `--info-text` for information (notices, toasts, StatusBadge), never
`--primary-text`. A theme's seed can name any palette colors; the generator keeps them apart
(`WARNING` and `INFO_DISTINCT` in `rules.ts`) and says so in its notes.

**Enforced by:** the token checks `tiers` and `status` (`npm run catalog -- check`, in
`check:design`), in all 35 themes.

## 119. Lines, the primary fill and the text selection show, in every theme

A data view's hairline (`--border-subtle`: the rules between table cells, the edges of cards) is at
least 1.2:1 on the page, and never stronger than the main line (`--border`). The primary fill, which
a checked checkbox and the on switch share, is at least 3:1 on the page (a non-text mark, WCAG
1.4.11), while its label keeps 4.5:1 on it. The text selection is at least 1.12:1 on the page, and
body text and links keep 4.5:1 on it (7:1 in high contrast), since selected text keeps its own
color. The generator solves each (`SUBTLE_LINE_MIN`, `SELECTION_MIN` and `ON_SELECTION` in
`states.ts`; the fill's floor is declared on `fill.primary-solid`).
*(2026-12-13, from the visual audit: Warm Studio Light's table lines were 1.16:1 and Dark's quiet
line was stronger than its main one; Everforest Light's primary fill was 2.69:1 and Solarized
Dark's 2.91; links on the selection were under 4.5:1 in eighteen themes, Everforest Dark's 3.34.)*

**Why:** a grid whose lines wash out loses its columns, and a quiet line louder than the main one
inverts the hierarchy. A checked box at under 3:1 reads as unchecked. A selection that swallows the
link inside it hides the very text being copied.

**Do instead:** draw data-view lines with `--border-subtle` and frames with `--border`; paint
selected text with `--color-parasol-selection` and leave its color alone. A hand-made theme sets its
own values and must pass the checks.

**Enforced by:** the token checks `lines`, `floors` (the primary fill) and `on-fill` (text on the
selection) (`npm run catalog -- check`, in `check:design`), in all 35 themes.

## 120. Menu rows nest in their menu

A menu reads down one text column: once any row has a leading icon, every row without one starts
its text where the icon rows' text starts, as macOS, Figma and Notion line up their menus. A section
heading has no icon of its own and starts at the rows' leading edge, over their icons, as Notion's
headings do: it heads the whole row, icon included. *(2026-12-14: "New view" over Table, List and
Gallery started at their text, so it read as one more row.)* A row's highlight is concentric with the menu: its corner is the menu's corner less
the inset the row sits in (6 − 4 = 2px at the default radius). A row with a shortcut is as tall as
one without, and a disabled option dims as a whole, its description with its label. *(2026-12-13,
from the visual polish audit: in the Flow menu, Rename and Delete started at 33px and Pinned to the
top, Sort captures by and Date at 11px; rows had the menu's own 6px corner 4px inside it, so the
highlight bulged; the rows with shortcut chips were 32.66px tall and the rest 32px; and a disabled
Select option's description was darker than its dimmed label.)*

**Why:** two text edges in one menu make it read as two lists. A highlight with the frame's corner
4px inside the frame looks swollen. Rows of mixed heights jitter, and a disabled option whose
second line stays dark reads as half available.

**Do instead:** nothing per menu. The kit's DropdownMenu and ContextMenu find a leading icon (an
`<svg>` first in a row, after a check row's indicator, or first in a switch or submenu row's name)
and set `--parasol-menu-lead` for the rest (`packages/ui/styles/app.css`); headings ignore it. An icon that trails the
row's text (a submenu's chevron) takes `data-menu-trailing` so it isn't read as a leading one.
`inset` still lines up a row by hand. Change the corners with `--parasol-menu-radius` or the inset,
never `--parasol-menu-item-radius` on its own.

**Enforced by:** `apps/catalog/tests/qa-components.spec.ts` (DropdownMenu: one text column with headings at the leading edge, equal
row heights, concentric corners; Select: a disabled option's description dims with its label), in
the `e2e-smoke` check on every pull request.

## 121. Buttons are rounded rectangles; pills are for chips, badges and floating notices

Every Button is a rounded rectangle, at every variant and size: filled, outline, ghost, labeled or
icon-only. A pill is for something that stands apart from the controls around it: a chip or tag you
add, remove or toggle (a filter chip, a suggestion chip, a person), a badge or count, and a notice
floating over content ("3 new messages", a toast's chip look). Switches, sliders and dots stay round.
*(2026-12-14, from the pill audit after the visual polish audit: action pills since 2026-11-25 put a
pill Copy Prompt in the Markup bar's rectangle tools, pill Area / Status / Priority between the
bulk bar's rectangle icons, a 1344px pill Load more across a table, pill pickers beside rectangle
fields, and filled icon buttons drew as circles beside rectangle ghost icons.)*

**Why:** a button sits beside fields, tabs, switchers, icon buttons and cells, which are all
rounded rectangles; a pill among them reads as a different kind of thing, and two geometries in one
bar look unplanned. A chip, badge or floating notice is meant to read as a separate object, which is
what the pill says.

**Do instead:** nothing per button: the kit Button's corners come from its size
(`button.variants.ts`). A hand-drawn button takes the radius scale (`--radius-lg`, or the row
family's `--parasol-radius-6`), never `rounded-full` or `999px`. A theme that wants everything round
sets `--parasol-shape-pill` (`shape.css`), which rounds buttons, chips and switchers together.

**Enforced by:** `packages/ui/src/components/button/pill-padding.test.ts` (no variant or size of the
Button rounds into a pill or a circle), in the `check` job on every pull request.

## 122. A row's icons sit on its first line

When a row's text runs to a second line (a long name that wraps, or a description under it), its
leading icon, its check and its trailing icon stay on the first line, centered in that line, as
Notion's and macOS's menus and pickers do. A one-line row looks the same as before: the first line
is the middle. *(2026-12-14: in the theme picker, Warm Studio Light's sun icon sat between its two
lines, and a Select option with a description put its check halfway down.)*

**Why:** the icon labels the name, so it belongs beside the name's first word. Centered on two
lines it lines up with nothing and reads as loose.

**Do instead:** nothing per row in the kit's menus, Select, Combobox and GalleryPicker: a row's
icon is one line tall and starts at the top (`packages/ui/styles/app.css`,
`gallery-picker.svelte`), and the check's box is one row tall from the top (`menuIndicatorClass`).
A hand-built row with an icon beside text that can wrap uses `align-items: flex-start` and gives
the icon `height: 1lh`.

**Enforced by:** `apps/catalog/tests/qa-components.spec.ts` (DropdownMenu: a row whose name wraps
keeps its check on the first line), in the `e2e-smoke` check on every pull request.

## 123. A dialog never throws away what was typed

A dialog, sheet or drawer that holds something a person wrote or changed, and that saves only when
they press its button, asks before it drops it: Esc, a click outside, its close and Cancel buttons,
a swipe down and the browser's Back open "Discard changes?" with Keep editing (focused, and what Esc
picks) and Discard. Back goes to the dialog on top, so one opened over it closes first. With nothing
typed it closes at once, and saving never asks. A dialog that saves as you go has nothing to ask
about. *(2026-12-22, from a check for lost work: one click beside a feedback dialog dropped
everything written in it.)*

**Why:** Esc and a click outside are easy to do by accident, and a swipe on a phone more so. Linear
asks to keep a draft and macOS sheets ignore clicks outside; losing the text is what neither does.

**Do instead:** set `unsaved` on the `Root` of a Dialog, Sheet or Drawer: `unsaved={text !== ''}`, or
a function that says so. Once the app has saved, set `open` to false: that never asks. Where the
text can be kept instead (a draft that is still there when the dialog opens again), keep it and
don't ask.

**Enforced by:** judgment, for setting it. What it does: `packages/ui/src/components/dialog/dialog-unsaved.test.ts`
and `dialog-back.svelte.test.ts` beside it, in the `check` job on every pull request, and
`apps/catalog/tests/data-loss.spec.ts`, on main and with the `full-e2e` label.
