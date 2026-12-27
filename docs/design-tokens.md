# Design tokens: color

The token package as a whole (the source JSON, the generator and what it writes, and the boundary
rule) is in [packages/tokens/README.md](../packages/tokens/README.md), with the token tiers in
[packages/tokens/tokens/README.md](../packages/tokens/tokens/README.md).
This page is the color roles and their contrast rules.

Text color comes from nine **text roles**, named the way shadcn/ui and Tailwind name them.
Values and contrast floors live in the token JSON (`packages/tokens/tokens/semantic/color.{light,dark}.json`;
`npm run tokens:build` (or `npm run tokens`) writes the CSS in `packages/tokens/generated/`, which `packages/ui/styles/parasol.css` imports;
`npm run check:design` fails when the committed output is stale);
the theme check's `floors` (`packages/tokens/build/theme/checks.json`, tested in `packages/tokens/build/theme/theme.test.ts`) enforces them.
The UI Lab shows it live: Dev → UI Lab → Foundations → **Color roles**. *(2026-10-06)*

| Role | Tailwind | Use it for | Min contrast | Light | Dark |
|---|---|---|---|---|---|
| `--foreground-strong` | `text-foreground-strong` | Headings, emphasis, the focus ring | 12:1 | `#161616` | `#fafafa` |
| `--foreground` | `text-foreground` | Body text, values, menu items | 10:1 | `#2e2e2e` | `#e0e0e0` |
| `--muted-foreground` | `text-muted-foreground` | Secondary text: labels, descriptions | 7:1 | `#4a4a4a` | `#c4c4c4` |
| `--subtle-foreground` | `text-subtle-foreground` | Hints, metadata, placeholders, section headers | 4.5:1 (AA) | `#666666` | `#a2a2a2` |
| `--primary-text` | `text-primary-text` | Links, accent-colored text, selected outlines | 4.5:1 (AA) | `#2a5fc4` | `#b4ccff` |
| `--destructive-text` | `text-destructive-text` | Errors, delete actions | 4.5:1 (AA) | `#b43f3f` | `#f97d7d` |
| `--warning-text` | `text-warning-text` | Warnings | 4.5:1 (AA) | `#9a522b` | `#f6bfa5` |
| `--success-text` | `text-success-text` | Success, connected states | 4.5:1 (AA) | `#447047` | `#d0eed2` |
| `--disabled-foreground` | `text-disabled-foreground` | Disabled text, decorative icons | 3:1 | `#808080` | `#7a7a7a` |

"Min contrast" holds against every page surface in both themes: `bg-0`, `bg-1`, `bg-2` and
the hover wash of both token layers (`--color-mode-*` and `--color-parasol-*`). The test also checks
that each step of the hierarchy stays at least 1.25× apart, so secondary and tertiary text
never collapse into one gray.

## Fills and their text

Solid fills come in shadcn's pair pattern: a fill and the `-foreground` that goes on it.
The foreground keeps 4.5:1 on the fill **and** its hover and pressed states, in both themes.

| Fill | Tailwind | Use it for | Light / dark | Foreground |
|---|---|---|---|---|
| `--primary-solid` (`-hover`, `-pressed`) | `bg-primary-solid text-primary-solid-foreground` | Primary and Capture buttons, checked checkboxes and toggles, selected options, selected date | `#2a6bd1` / `#2560c0` / `#2056ad` (same in dark) | white, 5.1:1 or more |
| `--destructive` (`-hover`, `-pressed`) | `bg-destructive text-destructive-foreground` | Solid delete buttons | `#d32f2f` / `#c62828` / `#b52424` | white, 5.0:1 or more |

The fill is called `primary-solid`, not shadcn's `primary`. It was named that while the old
`.bg-primary` surface class in the extension's global stylesheet collided with Tailwind's `bg-primary`.
Those old surface and text classes are now `parasol-bg-*` and `parasol-text-*`, so the shadcn
names (`bg-primary`, `bg-secondary`, `bg-accent`, `text-primary`) are free for the UI kit.

## Indicators

`--ring` (`ring-ring`, `outline-ring`, `bg-ring`) is for focus rings, selected outlines and
small active markers. It keeps 3:1 on every surface (WCAG 1.4.11). Today it equals
`--primary-text`.

`--control-border` (`border-control-border`, `bg-control-border`) is the boundary of a control
whose state you have to see: an unchecked checkbox or radio, and the filled track of an off
switch. It keeps 3:1 on every surface (#808080 in light, #7a7a7a in dark). Native checkboxes
and radios (menus, plugins) take the `.parasol-check` class from `twglobal.css`, which draws them
from the same tokens instead of Chrome's light box.

In forced colors (Windows High Contrast), `twglobal.css` gives every `:focus-visible` a
`Highlight` outline, paints switch thumbs and checked boxes in system colors, and marks the
selected tab with `Highlight`, because forced colors drop box shadows and fills.

## Tag and status colors

Each tag hue has a text color (`-1`) and a tint (`-2`) in both token layers
(`--color-parasol-red-1`, `--color-mode-red-1`, …). The text keeps 4.5:1 on every surface and on
its own tint, so a tag stays readable. Red, orange and green are aliases of the status roles.

## Categorical color

Eighteen hues for things that are a *kind*, not a status: a label, a folder, a calendar, a chart
series. Names describe the color: red, orange, amber, yellow, lime, green, teal, cyan, sky, blue,
indigo, violet, purple, pink, rose, brown, slate, gray (`HUES` and `type Hue` in
`@parasolui/tokens/hues`). Each has three roles, in every theme:

| Token | Use | Contrast |
|---|---|---|
| `--parasol-hue-<name>` | a dot, a bar, a fill | 3:1 on the page |
| `--parasol-hue-<name>-text` | text and icons in that hue | 4.5:1 on the page and on its tint |
| `--parasol-hue-<name>-tint` | a soft backdrop (a tag, an avatar, a hero) | |

The source is `packages/tokens/tokens/hues.json`: an OKLCH angle and chroma per hue, and one
lightness rule per color scheme, so a new theme gets them from its `scheme`. The generator writes
`packages/tokens/generated/hues.css` (import `@parasolui/tokens/hues.css`; `parasol.css` carries them, so `apps/starter` has them) and
`packages/tokens/generated/hues.ts` (`HUES`, `Hue`, `hueVars(hue)`). `packages/tokens/build/hues.test.ts` checks the contrast in
every theme.

Pass a `hue` to the kit parts that take one: Tag, Meter, MeterList (`hueOf`), Media and
SidebarItem. A status is never a hue: use StatusBadge or the status text roles (design rule 40).

**Size classes.** `@parasolui/tokens/viewport` has the window breakpoints, `BREAKPOINTS`
(`phone`, `compact`), `SizeClass` and `sizeClassOf(width)`; `@parasolui/ui/viewport` keeps the
current class reactive (design rule 42).

## Formula editor and AI surfaces

The formula editor (the extension's `formula-editor/` module) and the AI surfaces (AI block card,
Ask AI, AI autofill) paint only from these roles. Each is a reference to a text, tag or surface
token, so it keeps that token's floor in every theme (the theme generator writes the same refs,
`packages/tokens/build/theme/rules.ts`). Use the role, never the tag hue it points at.

| Token | Use | Points at |
|---|---|---|
| `--parasol-formula-function` | a built-in function name | `--color-parasol-purple-1` |
| `--parasol-formula-keyword` | `true`, `false`, `and`, `or`, `not` | `--color-parasol-blue-1` |
| `--parasol-formula-string` | a quoted string | `--success-text` |
| `--parasol-formula-number` | a number | `--warning-text` |
| `--parasol-formula-comment` | a `/* comment */` | `--subtle-foreground` |
| `--parasol-formula-operator` | operators and brackets (the formula's text color) | `--foreground-strong` |
| `--parasol-formula-error` | the wavy underline under an error, the error message | `--destructive-text` |
| `--parasol-formula-match` | the fill behind the matching bracket | `--color-parasol-blue-2` |
| `--parasol-formula-chip`, `-chip-text` | a property chip (the sheet overrides the fill with `--formula-token-bg: var(--parasol-tint-active)`) | `--color-parasol-bg-2`, `--foreground-strong` |
| `--parasol-formula-chip-selected` | a chip inside the text selection | the system `Highlight` at 55% |
| `--parasol-formula-chip-missing`, `-text` | a chip whose property is gone | the orange highlight, `--warning-text` |
| `--parasol-formula-chip-unreachable`, `-text` | a chip whose page can't be reached | `--color-parasol-red-2`, `--destructive-text` |
| `--parasol-formula-type-warning`, `-text` | the result-type pill when the type doesn't fit | `--color-parasol-orange-2`, `--warning-text` |
| `--parasol-ai-beam` | the beam around an AI block card while it writes | `--color-parasol-accent-primary` |
| `--parasol-ai-written`, `-text` | Ask AI's Written pill | `--success-text` at 12%, `--success-text` |
| `--parasol-ai-error`, `-text` | the wash behind an AI autofill error | `--destructive-text` at 10%, `--destructive-text` |
| `--parasol-editor-autofill-grip` | the grip dots on an autofill block's handle | white (the theme's lightest) |

**Masks.** A fade mask (`mask-image: linear-gradient(...)`) reads only alpha. Write its opaque
end as `var(--parasol-mask-opaque)` (a primitive, the same in every theme) and a partial fade as
`color-mix(in srgb, var(--parasol-mask-opaque) 8%, transparent)`, never `#000` or `black`.

**Text colors** in a formula's value (`style("Hi", "orange")`) paint like the block
editor's: the tag text (`--color-parasol-<hue>-1`, `--parasol-text-status-gray`) and the
highlight (`--color-highlight-<hue>`) for a `_background`.

## Code blocks in dark themes

A code block in a dark theme sits **one step above the page, never below it**, the way the
default Dark theme always did (#262626 on #1f1f1f). The step is `surface.raised-1`
(`--color-parasol-raised-1`): the page lifted by 0.029 in OKLCH lightness (`RAISED_1_DL` in
`packages/tokens/build/theme/rules.ts`), generated for every seeded theme and written by hand
for Dark, Hacker and Terminal Amber. Light themes raise with a shadow rather than a lighter
fill, so their `raised-1` is the page itself. *(2026-10-25.)*

**A near-black page takes a bigger step.** When the page's OKLCH lightness is under 0.2
(`NEAR_BLACK_L`; Dark's page is 0.239), 0.029 barely reads, so `raised-1` is 0.045 over the page
(`RAISED_1_NEAR_BLACK_DL`). Today that is Warm Studio Dark, Yin, High Contrast Dark, Hacker and
Terminal Amber. Inline code is too small for the fill alone to show there, so it keeps an edge.

| Token | Use | Light themes | Dark themes |
|---|---|---|---|
| `--parasol-code-bg` | a code block (the content editor, chat answers, Learn examples) | `bg-1` (Light, Sepia: `#f6f8fa`) | `--color-parasol-raised-1` |
| `--parasol-code-edge` | the block's hairline border | `tone.edge` | `border.1` |
| `--parasol-code-well` | code inside running text: Reader's blocks and inline code, chat inline code | `bg-1` | `--parasol-code-bg` |
| `--parasol-code-well-edge` | the border of a Reader code block | `tone.edge` | `--parasol-code-edge` |
| `--parasol-code-inline-edge` | a 1px inset ring round inline code and a plain Reader `pre` (`box-shadow: inset 0 0 0 1px …`) | transparent | transparent, or `--parasol-code-edge` on a near-black page |

Code text (`--parasol-code-fg`, the syntax colors and the comment gray) keeps 4.5:1 (its contrast
level's floor) on `--parasol-code-bg`: the generator solves a color that would miss it.
A seed may still override `code.bg` (with its reason). Enforced by
`packages/tokens/build/theme/codeWells.test.ts`.

## The annotator stage

The image annotator's toolbar, Backdrop pane and floating zoom bar are the page; the stage behind
the image is `--parasol-annotator-stage` (`annotator.stage`), which sets them apart. It is the hover
fill (`--color-parasol-hover`) in every theme except near-black ones (the same `NEAR_BLACK_L`), where
that step barely reads (Yin's was 1.04:1). There it is the page lifted by 0.074 OKLCH L
(`ANNOTATOR_STAGE_DL`, menu.panel-bg's step): Yin #121212, High Contrast Dark #1a1a1a, and by
hand Hacker #1b251a and Terminal Amber #2a2115. *(2026-10-25.)* Deep Sea Dark and
Synthwave aren't near-black, but their seeds' own hover is barely off the page (1.01 and 1.03:1),
so their seeds override the stage to the page lifted by 0.055 OKLCH L (#182c3b, #282537, about
1.17:1). *(2026-10-26.)* Enforced by
`packages/tokens/build/theme/annotatorStage.test.ts`.

## Text on control fills

The text ladder is solved on the page surfaces, but some text sits on a control's own fill, which
in a dark theme is lighter than every surface. Three tokens are solved on that fill instead
(`onFill` in `packages/tokens/build/theme/rules.ts`):

- `--color-parasol-control-placeholder` (`control.placeholder`): a secondary select's "Select..." on
  `--parasol-tone-button`. The subtle text where that keeps 4.5:1 there (7:1 in High Contrast).
- `--color-parasol-control-value` (`control.value`): that select's chosen value. The muted text, kept
  at least 1.25× (the ladder step) over the placeholder on the fill, so the placeholder always
  reads quieter than what you picked.
- `--color-parasol-control-track-foreground` (`text-parasol-control-track-foreground`): a segmented
  switcher's unpicked labels on `--color-parasol-control-track`.
- `--color-parasol-control-raised-foreground` (`text-parasol-control-raised-foreground`): the chosen
  segment's label on its pill, `--color-parasol-control-raised` (Radio, the desktop
  SegmentedControl). The strong text where that keeps 4.5:1 on the pill (7:1 in High Contrast).
- `--color-parasol-control-track-hover-foreground` (`text-parasol-control-track-hover-foreground`): an
  unpicked segment's label under the pointer, solved on `--color-parasol-control-track-hover`. The
  body text where that keeps its floor there (Everforest Light and Dark move it).

Radio's unpicked hover paints `--color-parasol-control-track-hover`, not the kit toggle's
`--parasol-tint-hover` wash: Radio repeats the kit's hover variants so tailwind-merge drops the wash.
The slot's value is that wash painted solid over the track (7% of the body text; High Contrast's
solid `surface.hover`), so it looks the same, but a theme restyles the switcher hover by
retheming this slot. *(2026-10-26, J10.)*

Where the rung already passes on the fill (Light, Dark, Sepia, Yin, Hacker, Terminal Amber,
both Neo Brutal) the token is that rung. Where the fill is so light that even body text can't sit
a ladder step over the placeholder's floor, `tone.button` moves toward the page until it can
(`roomForText`, at most halfway to the page): Nord Dark's #5c6475 → #51596a. Everforest Dark
moved too (#525b62 → #3d454c) until its text was solved on every fill (J11, below); now its body
text has room on the button and the select is the button again. Use these on
those fills, never `--subtle-foreground` or `--muted-foreground`. *(2026-10-26, J9: Nord Dark's
placeholder was 2.97:1 on its select.)* Enforced by
`packages/tokens/build/theme/controlText.test.ts`.

The switcher's pill works the same way: where no lightness of the strong text reaches its floor
on `control.raised`, the pill moves toward the page just until it does (`roomForLabel`). Only
Nord Dark needs it: even white was 4.31:1 on its #727a8c, now #6d7587 (4.62:1). Everforest Dark's
chosen label moves instead (#e5ddcd 4.02:1 → #f3eada 4.55:1). *(2026-10-26, J10.)* The
extension's screen-measuring theme check sees the sliding pill behind the chosen label
(`underlay` in its `scripts/theme-check/measure.mjs`), so a pill too close to its label fails there too. <!-- ref-ok: the extension's code, not this repo -->

## Text on every fill

Design rule 72. The control text above was the first case of a general rule: every text token is
solved on every fill a component paints it on, not only on the page surfaces. The list of those
pairs is the **text-on-fill map**, `TEXT_ON_FILL` in `packages/tokens/build/theme/textOnFill.ts`.
Each entry names a text token, the fills it sits on, its floor (4.5:1; 7:1 in High Contrast, via
the theme's contrast level) and where components paint it. A fill is a layer spec:
`surface.tint-active@surface.bg-1` is a selected row in the sidebar, `self*0.12@rows` the text's
own color at 12% over every row (a status pill), `button.secondary~text.foreground*0.05` an OKLCH
mix (`color-mix(in oklch, …)`, the kit's secondary hover), and `rows` and `surfaces` expand to
every row wash and page surface.

What it covers today:

- **The ladder on rows.** Strong, body and muted text on the hover and selected washes over the
  page and the sidebar; subtle and the colored texts (primary, destructive, warning, success) on
  hovered rows and a selected row on the page. Body text also sits on the option chips'
  fills.
- **Buttons.** `--color-parasol-btn-secondary-foreground` (`text-parasol-btn-secondary-foreground`, and
  the kit's `--secondary-foreground`) on the secondary fill, its 5% hover and the key chip on it
  (a toast's Undo ⌘Z); `--color-parasol-btn-secondary-hover-foreground` on the hover and pressed
  fills; the red text on `tag.red.2` (danger buttons) and on `destructive/10`.
- **Status pills.** `--color-parasol-status-ok|warn|error|info` (StatusBadge's `--tone`) on the pill
  StatusBadge paints (its own color at 12%) over every surface and row, selected table rows
  included; `--color-parasol-status-neutral` on the muted pill (J15). The kit Badge's secondary hover
  fills (`--parasol-badge-secondary-hover`, 8% OKLCH, and the link's 80% wash in kit.css) are on
  `--color-parasol-btn-secondary-foreground`'s list.
- **Key chips.** `--color-parasol-kbd-foreground` (ShortcutKeys' default label) on the chip's wash
  over every surface and row, and in the Capture and Save as flow dialogs' tinted wells.
- **Tooltips.** `--color-parasol-tooltip-bg` (`--parasol-tooltip-bg` in kit.css) is the body text, moved
  away from the page color only where the page color, or a key chip on the tooltip, would miss
  its floor on it (Everforest Light #546169 → #2c3840).
- **Control fills, tags, option chips and code** (J9, J10 and the tag pairs).

How a pair is met, in order:

1. **The text already passes:** it stays the ladder rung (`onFill` returns the rung). This is
   so for most pairs in Light, Dark and most themes.
2. **The text moves:** the smallest lightness move, hue kept, that keeps its floor on every fill
   it sits on and on the page (`onFill`, `solve`). The ladder itself is solved this way, so a
   theme's subtle text is the lightest (dark) or darkest (light) gray that holds on a hovered row.
3. **The fill moves:** where no lightness of the text reaches the floor, the fill moves away from
   its text just far enough, hue kept (`roomForLabel`, `fillFor`). Nord Dark's secondary button
   #62697b → #5c6475 and its hover #727a8c → #6d7587.

`packages/tokens/build/theme/textOnFill.test.ts` checks every pair in all 30 theme files,
hand-made ones included; a theme that misses one fails the build's tests, with the pair and where
it's painted. *(2026-10-26, J11: Everforest Light and Dark had over 400 contrast failures in the
theme check between them, most of them text on a hovered or selected row.)*

Colors that changed in the hand-made themes: Light's warning text #9d532c → #9a522b; Dark's
subtle text #9a9a9a → #a2a2a2, its secondary hover #7a7a7a → #767676 and its secondary label
#e2e2e2 (body is #e0e0e0); Sepia's destructive, warning and success text a step darker.

Not in the map yet: StatusBadge's 12% self-tinted pill (the theme check can't measure oklab
washes) and the tooltip's muted text (`--parasol-tooltip-fg-muted`).

**Adding a pair:** when a component paints a text token on a fill the map doesn't list, add the
entry (text, fills, floor, where) and rebuild. The generator solves it in every seeded theme; a
hand-made theme that misses it fails `textOnFill.test.ts` with the value to fix.

## Rules

- **Pick a role, not a gray.** Never use a gray-scale or accent-scale utility
  (`text-parasol-gray-500`, `text-parasol-accent-500`) or a hex value for text.
  `parasol-check` fails on both (`text-roles`, `hardcoded-text-color`), and its baseline stops
  hex text colors from growing.
- **Text on a fill uses the fill's `-foreground`**, never `text-white`.
- **No opacity on text.** Opacity lowers contrast below the role's floor. If text needs to
  be quieter, use the next role down.
- **Placeholders use `subtle-foreground`**, at full opacity (this is what shadcn does with
  `placeholder:text-muted-foreground`; our subtle role is the AA floor).
- **`disabled-foreground` is only for disabled or decorative things.** WCAG exempts disabled
  text from 4.5:1. Anything a user must read uses `subtle-foreground` or stronger.
- **No `dark:` text overrides.** Roles already switch with the theme.

## Older names

Every older text token is an alias of a role, so existing code keeps working and changes
color with the roles. Prefer the role in new code.

| Role | Aliases |
|---|---|
| `foreground-strong` | `--color-parasol-text-0` (`text-parasol-text-0`), `--color-mode-text-0`, `--text-active` |
| `foreground` | `--color-parasol-text-1`, `--color-mode-text-1`, `--text` |
| `muted-foreground` | `--color-parasol-text-2`, `--color-mode-text-2`, `--text-secondary` |
| `subtle-foreground` | `--color-parasol-text-3`, `--color-mode-text-3`, `--text-tertiary` |
| `primary-text` | `--color-mode-accent-color-text`, `--color-mode-accent-color`, `--ring` (same value) |
| `destructive-text` | `--color-parasol-red-1`, `--color-mode-red-1`, `--color-mode-button-foreground-danger` |
| `warning-text` | `--color-parasol-orange-1`, `--color-mode-orange-1`, `--color-mode-warning-color` |
| `success-text` | `--color-parasol-green-1`, `--color-mode-green-1` |
| `primary-solid` | `--color-mode-accent-color-capture` (and `-hover`) |
| `destructive` | `--color-parasol-btn-danger*`, `--color-mode-button-bg-danger*` |
| `disabled-foreground` | `--color-parasol-text-4`, `--color-mode-text-4` |

## Elevation

The popup card and the surfaces inside it lift off what's behind them with a lit edge and a
layered shadow (preset 4 of the Separation design gallery, which is kept outside the repo). Tokens
in `packages/tokens/tokens/semantic/elevation.{light,dark}.json`, light and dark:

- `--parasol-edge-lit`: the card's edge, drawn inside it: a hairline ring (`--parasol-edge-hair`) and a
  1px highlight along the top (`--parasol-edge-hi`). No 1px border line.
- `--parasol-elevation-card`: the ambient + key shadow. The page popup and the launcher get it as
  drop-shadows on their iframe from the content script (`card-elevation.ts`),
  so it paints outside the frame without taking the page's clicks; keep the two in step.
- `--parasol-elevation-chat-box`: round a chat box, a soft shadow on every side in a light theme and none in a
  dark one, where the box's fill is a step lighter instead (`--color-parasol-field-bg`).
- `--parasol-elevation-fab`: the same layers at the minimized button's size.

Surfaces inside the card get the same edge with a smaller shadow:

- `--parasol-elevation-popover`: popovers, menus and dropdowns (Data Picker, property popover,
  Icon and Cover popovers, the ⋯ menus, mention and slash menus, the date popover). It starts
  with `--parasol-edge-top`, a 1px highlight along the top, and pairs with a `--parasol-edge-hair`
  border. A surface with no border uses `--parasol-elevation-popover-ring`, which draws the
  hairline as a ring. shadcn menus and popovers read it through `--parasol-menu-shadow`.
- **The popover fill is the menu surface.** `--popover` (kit Popover, dialog content, toasts,
  the calendar's selects, the icon picker, the capture bar) is `menu.bg`
  (`--color-parasol-menu-bg`), the same fill as the ⋯ menus, never the page (`surface.bg-0`) directly.
  In most themes the two are equal; a theme whose page is too dark for a shadow to show (Yin:
  #161616 over #101010) or that lifts its menus (Sepia: #fffaf0 over #fbf6ea) sets `menu.bg` one
  step up, and every floating surface follows. *(2026-10-25.)*
- `--parasol-elevation-dialog`: dialogs and modals get the full card shadow (`--parasol-dialog-shadow`
  for shadcn dialogs). Overlays put a dim scrim behind them.
- The shadow alphas (`--parasol-card-a1`…`a4`, `--parasol-popover-a1`…`a4`) are separate tokens so the
  UI Lab's Shadow knob (`--parasol-shadow-strength`) can scale them.


### Shape

A theme can also change shape: outline widths, hard offset shadows, press motion, soft-shadow
share, icon stroke and font, through `packages/tokens/tokens/semantic/shape.json` (`--parasol-shape-*`, `--parasol-font-theme`).
Every default draws nothing. The contract and the CSS that reads the tokens are in
[packages/ui/styles/shape.css](../packages/ui/styles/shape.css).
## Spacing roles

Spacing and sizes that change with density. The popup's values are the default; a subtree with
`.parasol-desktop` or `data-parasol-density="desktop"` gets the desktop ones. They come from the 4px
`--parasol-space-*` scale (source: `packages/tokens/tokens/semantic/space*.json`). Rule 36 in
design-rules.md says how they nest: `gap < inset ≤ section gap ≤ page pad`.

| Token | What it spaces | Popup | Desktop |
| --- | --- | --- | --- |
| `--parasol-gap` | Between related items in one group: cards in a grid, fields in a form, buttons in a cluster | 8px | 12px |
| `--parasol-inset` | Padding inside a panel, card or toolbar | 12px | 16px |
| `--parasol-section-gap` | Between sections of a page or panel | 16px | 32px |
| `--parasol-page-pad` | Between a page's content and the edge of its area | 16px | 40px |
| `--parasol-gutter` | Between chrome (a header, a table's first column) and the window edge. Never above the page pad | 12px | 24px |
| `--parasol-row-h` | Height of a list, table or nav row (a size, not a gap) | 32px | 32px |

On a phone, `DesktopShell` sets `--parasol-page-pad` and `--parasol-gutter` to 16px at every density.

`packages/tokens/build/density.test.ts` checks the order for both densities.

### Bar and control sizes

Fixed sizes for the bars and controls every pane shares (`size.bar`, `size.icon-button` and
`size.field-row` in `space.json`). Use them rather than a pixel height, so two bars side by side
keep the same height and their controls center on one line.

| Token | What it sizes | Value |
| --- | --- | --- |
| `--parasol-bar-h-chrome` | A pane's header and footer (the flow editor's and the launcher's) | 48px |
| `--parasol-bar-h-tool` | A toolbar under a header or over a reading panel (destination bar, picker column toolbar, Display bar) | 40px |
| `--parasol-control-h-xs` … `-lg` | Buttons, fields, selects and segmented controls: xs 20, sm 28 (the icon button's height), md 32 (the default, every text field), lg 36. The same at the compact and desktop densities, 24 / 32 / 36 / 40 at large; until 2026-12-13 the compact density's were 20 / 24 / 36 / 40 | 20 / 28 / 32 / 36px |
| `--parasol-icon-button-md` | An icon button in a chrome bar or a tool bar, the height of the tab switchers beside it (`--parasol-tab-height`) | 28px |
| `--parasol-icon-button-sm` | An icon button in a dense row (a property row's end, the cover's hover actions, a card's header) | 24px |
| `--parasol-field-row-h` | One property row (label and value cell) in the side-by-side property list | 44px |
| `--parasol-icon-md` | An icon in a 28px button, and a row's leading object icon (a flow's icon box of 24px or more) | 16px |
| `--parasol-icon-sm` | An icon in a 24px button, a row, a menu, a tab or a chip | 14px |
| `--parasol-icon-stroke` | The stroke of every outline icon (Lucide's own is 2); the kit's `app.css` (and the extension's `twglobal.css`) applies it | 1.75 |

The kit Button: `size="icon-sm"` is the 28px button (16px icon), `size="icon-bar"` the 28px
tool-bar button (14px icon, never smaller on screen below 100%), `size="icon-xs"` the 24px one
(14px icon). `size="icon"` (32) and `icon-lg` (36) are not used in the popup. A header button that
must not shrink on screen below 100% popup scale is `icon-sm` with
`size-[calc(var(--parasol-icon-button-md)/min(var(--parasol-ui-scale,1),1))]`, as Back, ⋯ and X are.
Design rules 63 and 64; in the extension, `e2e/tests/scale-tokens.test.mjs` measures them on the real screens. <!-- ref-ok: the extension's test, not this repo -->

## Type scale

Five steps, the only interface font sizes (design rule 62), each a different size. The compact
(default) and desktop densities read the same ramp (`packages/tokens/tokens/semantic/type.json`);
large is a step up (`type.large.json`). Each step has a whole-pixel line height. In CSS use the variables, in markup the Tailwind utilities
(`twglobal.css`); `cn` and `tv` know the utilities are sizes (`@parasolui/ui/utils`), so a caller's
`text-foreground` no longer drops them.

| Step | CSS | Tailwind | Size / line | For |
| --- | --- | --- | --- | --- |
| caption | `--parasol-type-caption` | `text-caption` | 12 / 16 | Section headers (600), keyboard chips, counts, badges. The floor (`--parasol-type-min`, rule 92); 11 until 2026-11-20 |
| label | `--parasol-type-label` | `text-label` | 13 / 18 | Secondary lines, hints, metadata, small buttons, tabs, menu items |
| body | `--parasol-type-body` | `text-body` | 14 / 20 | The default: row names, labels, values, settings rows, button labels (500), fields |
| title | `--parasol-type-title` | `text-title` | 16 / 22 | A screen or card title, an empty state's title, a search field (500 or 600) |
| heading | `--parasol-type-heading` | `text-heading` | 20 / 28 | A page heading (account, onboarding, a big number) |

Weights: 400 for text, 500 for buttons, labels and names, 600 for titles and section headers.

**The floor** (`font.floor.min`, `--parasol-type-min`, design rule 92): no text anywhere is smaller than
the caption step, 12px. It is the scale's smallest step, not a size of its own; parasol-check's
`min-text-size` lint flags anything below it, in the kit and in apps.

Emphasis between two buttons comes from the fill, not the size or weight (critique #14: Actions
and Capture are both 13/500). Not interface text, so not on the scale: a capture's own content
(the content editor's headings, the Notion page preview), the Reader's article. Tailwind's
`text-xs`/`text-sm`/`text-base`/`text-xl` are the steps under other names (caption, body, title,
heading), so markup copied from elsewhere follows the density; in this repo they, `var(--text-*)`,
`--parasol-font-size-N` and raw `font-size` px/rem are still ratcheted (rule 62).

**Weights** (`font.weight`): `--parasol-font-weight-regular` 400, `-medium` 500, `-semibold` 600 and
`-bold` 700, named as Figma and macOS name them. In a component's own CSS write
`font-weight: var(--parasol-font-weight-semibold)`, not a bare number; in markup Tailwind's
`font-medium`/`font-semibold` are the same weights.

Three named one-offs sit outside the steps (`font.named`, rule 62): `--parasol-type-field-name` (16, the
Name field, 600), `--parasol-type-usage-number` (30, the AI Usage total) and `--parasol-type-chart-number`
(26, a ChartCard's headline number). Emoji and letters drawn
as text use the icon sizes in an icon slot (`--parasol-icon-sm` 14, `--parasol-icon-md` 16) and a ratio of
their box elsewhere (`--parasol-glyph-ratio` 0.55, `-fill` 0.8, `-initial` 0.4).

## Radius

One scale: 2, 4, 6, 8, 12 and full (`--parasol-radius-*`, `packages/tokens/tokens/primitive/radius.json`).
Three corner radii for controls (critique #27): `--parasol-radius-4` / `--radius-sm` for a checkbox,
chip or small tile; `--parasol-radius-6` / `--radius-md` for buttons, fields, rows' inner fills, menu
items and icon tiles; `--parasol-radius-8` / `--radius-lg` for cards, list rows and menus.
`--parasol-radius-12` / `--radius-xl` is the dialog card's. A control inside another keeps its
parent's radius minus the padding between them (a switcher's pill: 8 outside, 6 inside at 2px).
Pills (`rounded-full`) are for switches, sliders, dots, chips, badges and floating notices, never a button: buttons are rounded rectangles at every variant and size (design rule 121). `--parasol-radius-2` is for hairline
marks (a selection box, an inline code chip). Nothing sits between the steps: the older
`--radius_xs` … `--radius_xxl` scale, the `--parasol-radius-part-*` in-betweens (1 to 14px) and
`--parasol-button-radius-lg` (9.4px) were removed on 2026-12-13; a record card is 8, a board
column 12.

## How it's enforced

`npm run check:design` runs the design rules and these contrast tests, and CI fails a pull request
when it fails. The catalog's axe scan checks every example on a real page
(`apps/catalog/tests/a11y.spec.ts`).

## Not covered yet

- **Borders and input outlines** (`--color-parasol-border-1` and friends) are under 3:1. Text inputs
  are identified by their label, placeholder and fill, so WCAG doesn't require it. Checkboxes,
  radios and switches don't have that, so they use `--control-border` (above).
- **Translucent accent tints** (`bg-parasol-accent-primary/30` behind `text-primary-text`) aren't in
  the contract, because the tint depends on what's under it. The axe scan catches the ones on
  real screens.
- **`--color-mode-accent-color-hover`** is used as both text and fill and isn't covered.
