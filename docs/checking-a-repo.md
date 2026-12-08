# Checking a repo against Parasol UI's rules

For an agent (or a person) working in **another repo**. Parasol UI's design rules can be checked
against any repo's source without that repo using the kit, installing anything, or importing
Parasol UI as its design system. The checker reads source files as text: Svelte, CSS, SCSS, TS, JS and
HTML.

```bash
parasol-check                # check the repo you are in
```

Put `parasol-check` on your PATH (for example a link in `~/.local/bin`), or run it from a Parasol UI
checkout: `node <path-to-Parasol UI>/packages/checks/bin/parasol-check.mjs`. It needs Node 22 and nothing
else. It exits 0 when the repo passes, 1 when it doesn't, 2 when it was called wrongly.

## What runs

Three things, all from one command:

1. **Lints on the code** (23 of them): no `outline: none` without another focus ring, no native
   `title` tooltips, nothing revealed on hover only, no transitions on layout, no color literals
   outside the token files, and so on. `parasol-check lints` lists them. Each belongs to a numbered
   rule; `parasol-check explain <lint>` prints the rule, why it exists and what to do instead.
2. **Kit-only lints** (11 of the 23), which name the kit's own parts and tokens (use the kit
   `Button`, the type scale, the spacing tokens). They run only in a repo that depends on
   `@parasolui/ui`, and are off everywhere else, so a repo with its own design system isn't told to use
   Parasol UI's.
3. **Contrast**, if the repo asks for it: color pairs read out of its own CSS custom properties,
   per theme (see [Contrast](#contrast)).

56 of the 74 rules can't be checked by a script. `parasol-check rules --review` lists them; read
the ones that touch what you are building (`parasol-check explain 22`). Some are about a browser
extension's popup and editor and won't apply.

## While you work

```bash
parasol-check --changed            # only what your uncommitted work added (compared with HEAD)
parasol-check --changed main       # only what this branch added
parasol-check --files src/lib/Foo.svelte src/app.css
parasol-check --json               # the same report, for a script
```

`--changed` is the one to run before you say a change is done: it reports only findings that
weren't there at that revision, so old problems in a file you touched don't drown out yours.

A finding looks like this:

```
src/lib/Toolbar.svelte
    42  native-tooltip (rule 23)  a native title tooltip (<button title="Save">)

What to do
  native-tooltip: Use the project's tooltip component, not a `title` attribute (keep an aria-label for the name).
```

With `--json`, each error is `{ file, line, lint, rule, level, what, fix, about }`; `ok` is the
verdict.

## Fix it, don't silence it

- **Fix the code.** The "What to do" line says how; `explain` says why.
- **A real exception gets a reason, in the code**, where the next reader sees it:
  - `/* focus-ok: <how focus is shown instead> */` in or just above the rule or tag, for
    `outline-none` and `hover-reveal`.
  - `<!-- button-ok: <why this isn't a kit Button> -->` for `raw-button`.
  - `// link-ok: <why this link is safe>` on the tag or line, or within the three lines above,
    for `unguarded-link`.
  - `<!-- ellipsis-ok: <why this field may clip> -->` on the tag or within the three lines above,
    for `placeholder-ellipsis`.
  - `// palette-data: <what the colours are>` in a file's first five lines when the file *is*
    color data (a chart palette, user swatches), or name it `*.palette.ts`.
- **Don't** raise the baseline, turn a lint off, or add a file to `allow` to get a run to pass.
  Those are the repo owner's calls: ask.

## Setting a repo up

Nothing is needed to run it. Two files make it part of the repo:

```bash
parasol-check init                # writes parasol-check.json with what it detected
parasol-check --update-baseline   # records today's findings as the starting point
```

**`parasol-check-baseline.json`** is what the repo had on day one: findings per lint, per file, as
counts. From then on a file fails only when it goes *over* its count, so old code doesn't block
new work. Re-running `--update-baseline` only lowers counts (a fixed file drops out); it never
adds any. Commit both files.

**`parasol-check.json`**, every field optional:

```jsonc
{
	"include": ["src"],              // folders or globs to read. Default: src, app, lib, packages, apps (those that exist)
	"exclude": ["src/vendor"],       // node_modules, dist, build output, dot-folders and tests are always left out
	"kit": false,                    // true turns the kit-only lints on. Default: true when package.json depends on @parasolui/ui
	"app": ["src"],                  // with "kit": the app's own code (the kit's source is held to less)
	"tokens": ["src/app.css"],       // where colours are defined; literals there aren't counted. Default: found by looking
	"lints": { "color-literal": "warn", "focus-halo": "off" },   // off, warn or error
	"allow": { "no-scrollbar-track": ["src/styles/scrollbars.css"] },   // files one lint leaves alone
	"baseline": "parasol-check-baseline.json",
	"contrast": { /* below */ }
}
```

A stylesheet that sets eight or more custom properties to color literals is taken to be a token
file, which is right for a shadcn `app.css`. The report says which files it took; name them in
`tokens` if it guessed wrong.

## Contrast

```jsonc
"contrast": {
	"css": ["src/app.css"],                              // where the custom properties are set
	"themes": { "light": ":root", "dark": ".dark" },     // name → the selector that sets it. Default: found by looking
	"preset": "shadcn",                                  // --foreground on --background, --primary-foreground on --primary, …
	"pairs": [
		{ "text": "--muted-foreground", "on": ["--background", "--card"], "min": 4.5 },
		{ "text": "--foreground", "on": ["--hover@--card"] },   // stacked: the hover wash over the card
		{ "text": "--ring", "on": ["--background"], "min": 3 }  // not text: 3 to 1
	]
}
```

Each pair is checked in every theme with WCAG contrast; `min` defaults to 4.5. A theme can also
be `"@media (prefers-color-scheme: dark)"`. Values may be hex, `rgb()`, `hsl()`, `oklch()`,
`oklab()`, bare shadcn HSL channels, `var()` chains and `color-mix()`. List the pairs your
components really paint: text on a hovered row, on a selected row, on a button and its hover.
That is rule 72, and it is where unreadable text hides.

## While editing, automatically (Claude Code)

A hook that runs after every edit and hands the agent only what that edit added. In the repo's
`.claude/settings.json`:

```json
{
	"hooks": {
		"PostToolUse": [
			{
				"matcher": "Edit|Write|MultiEdit",
				"hooks": [{ "type": "command", "command": "node <path-to-Parasol UI>/packages/checks/hooks/claude-edit.mjs" }]
			}
		]
	}
}
```

It is silent unless the edit added a finding.

## What it can't tell you

- It reads text with patterns, not a parser. A few lints are heuristics
  (`hover-over-selected` most of all): if one is wrong about your code, say so to the repo's
  owner; don't contort the code.
- It doesn't run the app, so nothing about how a screen looks, moves or reads to a screen reader
  is checked. The review rules are for that.
- Contrast covers the pairs you list, in the themes it can see in the CSS.

## For this repo

Parasol UI checks itself the same way (`parasol-check.json`, `parasol-check-baseline.json` at the root):
`npm run check:rules` runs the token checks and the lints, and the catalog shows every check and
where it stands under **Checks** (http://localhost:5330/#/check). The lints are in
`packages/checks/src/lints.mjs`; add one there with its rule number, a title and a fix, and it
appears in the CLI and the catalog.
