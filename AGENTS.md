# Parasol UI: agent instructions

How changes get made is in [docs/process.md](docs/process.md): the PR loop, the fix ladder, and
failing tests for bugs. This file lists only this repo's rules.

Each rule says how it's enforced:

- **Checked by** names the tool that fails CI when the rule is broken.
- **Warned by** names a tool that reports it but doesn't fail CI.
- **Judgment** means no tool checks it. These are the rules to move up the fix ladder.

## Before a PR

Run `npm test`, `npm run check` and `npm run check:design`. All three must pass. CI also runs
`npm audit signatures` and `npm audit --audit-level=high --omit=dev`.

## Rules

- **Every part has a unit test, a catalog example and an ARIA snapshot** (the snapshot once it
  has an example), or an exemption with a reason in `apps/catalog/tests/coverage-known.json`.
  Checked by: `npm run check:coverage`. Giving each exemption an issue in its `task` field:
  judgment.
- **A new part is listed in `packages/ui/COMPONENTS.md`.** Checked by: `npm run check:coverage`,
  which reads the list.
- **A change to a component keeps its catalog example working.** Judgment (until the Playwright
  specs run in CI).
- **Follow the design rules** in `docs/design-rules.md`. Checked by: `parasol-check` for the
  lints at error level; warned by it for the rest; judgment for rules no lint covers.
- **Picking one option from a menu closes the whole menu** and returns focus to its button;
  checkbox and switch rows stay open. Build single-choice rows with `DropdownMenu.RadioItem` /
  `ContextMenu.RadioItem` (no `closeOnSelect`); the only way to keep one open is a named
  `livePreview="<reason>"`. Checked by: `parasol-check` (`single-choice-menu`) and the kit's
  component tests (`choice-rows.test.ts`).
- **Don't raise the `parasol-check` baseline, turn a lint off or add a file to `allow`** to get a
  run to pass. Fix the code. A real exception gets a `<lint>-ok: <reason>` comment on the line
  (`spelling-ok:`, `name-ok:`, `label-ok:` and the others listed in
  `packages/checks/src/lints.mjs`). Judgment.
- **Design tokens are built, not hand-edited.** Change the source and run `npm run tokens`.
  Checked by: `npm run tokens:check`.
- **UI text uses US spelling.** Warned by: `parasol-check` (`us-spelling`). Docs and Markdown:
  judgment.
- **Use the names other apps use** for controls and settings. Warned by: `parasol-check`
  (`label-standard`, from `packages/checks/src/names.mjs`) for names already corrected; judgment
  for new ones.
- **Types check.** Checked by: `npm run check` (svelte-check).
- **No package runs install scripts.** Checked by: `.npmrc` and `npm ci --ignore-scripts` in CI.
- **Direct dependencies and devDependencies are pinned to exact versions**; peer dependencies are
  ranges. Judgment (`.npmrc` pins what `npm install` adds, but nothing fails on a hand-written
  range).
- **GitHub Actions are pinned by commit SHA.** Checked by: the repo's Actions setting, which
  refuses unpinned actions.
- **Nothing is pushed to `main` directly.** Checked by: the `main` ruleset (changes only through
  a PR, the `check` job must pass, squash only).
- **Agents never merge a PR**; the maintainer does. Judgment (the ruleset requires no approval, so
  anyone with write access could merge).
- **Svelte 5 runes, TypeScript, tabs.** Judgment.
- **Write plainly**, without the patterns in Wikipedia's "Signs of AI writing". Judgment.
- **One PR per issue; the agent that wrote a PR doesn't review it.** Judgment.

## Fixes are invariants

A fix states what must always be true and makes it true. The story of the mistake goes in the
issue, the PR and the commit message, never in the code. Details and the review checklist:
[docs/process.md](docs/process.md#fixes-are-invariants).

- **Corrections become invariants.** No code, comment, test name or UI text mentions the wrong
  value, the old behavior, or an issue or PR number. Checked by: `parasol-check`
  (`comment-history`, design rule 116) for issue and PR numbers, "…, not <number>" and "used to
  be" in comments and test names. Other ways of telling the history, and UI text: judgment.
- **Comments say a non-obvious why, in one line.** No restating the code, no history. Warned by:
  `parasol-check --changed` (`long-comment`) for a new comment over three lines that isn't a
  module's or an API's doc. Judgment otherwise.
- **Tests check classes, not incidents.** Extend a shared invariant sweep ("nothing covers a
  hovered row", "no menu text overflows") or add a lint before writing a new spec file. A new
  single-purpose test needs a sentence in the PR on why no general check covers it. Shared
  Playwright helpers live in one place. Judgment (the reviewer checklist).
- **Names grow with scope.** Single letters (`i`, `el`, `r`) only in a scope a few lines long.
  Judgment until ESLint lands (#19); then checked by ESLint's `id-length` with those exceptions.
- **Fix at the lowest rung** of the fix ladder: the code's shape or a component, then a type, then
  a lint or a shared test, then a written rule. See
  [docs/process.md](docs/process.md#the-fix-ladder). Judgment.
