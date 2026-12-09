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
- **Menus are as wide as their widest option**, up to 20rem (or the window less 1rem), and never
  narrower than their search placeholder: a menu's list gets `min-w-*`, never a fixed `w-*` or its
  own `max-w-*` (`wide` lets the rare one grow to the window). Kit labels fit whole; user-created
  text in a row (a view's or property's name) goes in `DropdownMenu.ItemText`, which ends in "…"
  with the whole text in a tooltip only while cut (design rule 115). Checked by: `parasol-check`
  (`menu-width`). The Playwright check `apps/catalog/tests/menu-fit.spec.ts` also catches a cut row
  or placeholder, a menu over 20rem and a long name without its tooltip, but doesn't run in
  CI yet.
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
- **Agents never run `git stash`.** The stash list is shared by every worktree, so parallel
  agents pop each other's stashes. For a before/after run, use a throwaway worktree
  (`git worktree add ../scratch <base>`) or `git diff > patch` and `git apply -R`; see
  [docs/process.md](docs/process.md#bugs-come-with-a-failing-test). Checked by: the Bash hook
  (`packages/checks/hooks/no-git-stash.mjs`, wired in `.claude/settings.json`), which blocks the
  command for Claude Code agents. Other agents and people: judgment.
- **Agents never merge a PR**; the maintainer does. Judgment (the ruleset requires no approval, so
  anyone with write access could merge).
- **Svelte 5 runes, TypeScript, tabs.** Judgment.
- **Write plainly**, without the patterns in Wikipedia's "Signs of AI writing". Judgment.
- **One PR per issue; the agent that wrote a PR doesn't review it.** Judgment.
- **Open the PR as a draft at your first push**, with `Fixes #N` in its body, and mark it ready
  when the checks pass. A linked draft PR is how the issue and the project board show the work is
  taken, so two agents never start the same issue. Judgment.
- **Issues, PRs, comments and the project board are public, like the code.** Write nothing there
  you wouldn't commit: no secrets, personal data, private names or paths that exist on one
  machine. The board holds only issues; an idea becomes an issue, never a draft item typed onto the
  board, since a draft item is public too and nothing reviews it. Judgment.

## Fixes are invariants

A fix states what must always be true and makes it true. The story of the mistake goes in the
issue, the PR and the commit message, never in the code. Details and the review checklist:
[docs/process.md](docs/process.md#fixes-are-invariants).

- **Corrections become invariants.** No code, comment, test name or UI text mentions the wrong
  value, the old behavior, or an issue or PR number. Checked by: `parasol-check`
  (`comment-history`, design rule 116) for `#N`, "issue N", "PR N", this repo's issue and PR
  links, "used to be", and "…, not <number>" beside a history word ("was", "fixed", "bug").
  Other ways of telling the history, and UI text: judgment.
- **Comments say a non-obvious why, in one line.** No restating the code, no history. Warned by:
  `parasol-check --changed` (`long-comment`) for a new comment over three lines that isn't a
  module's or an API's doc; the edit hook and the pull request's CI run show it. Judgment
  otherwise.
- **A comment never restates what a test enforces.** If a test or a lint keeps it true, the
  comment goes. Judgment.
- **A magic number gets a name, is read from its source of truth, or goes.** A size comes from
  the layout or the CSS (`getBoundingClientRect`, a custom property, a class), never a px value
  written into script; a comment explaining the number is not a fix. Warned by: `parasol-check
  --changed` (`css-size-in-js`) for a px size in a script string. Other numbers: judgment.
- **Tests check classes, not incidents.** Before a new spec file, extend a shared sweep or add a
  lint: `sweepBar` (`packages/checks/src/bar-sweep.mjs`, used by
  `apps/catalog/tests/bar-sweep.spec.ts`) for anything in a toolbar, or a `parasol-check` lint.
  Playwright helpers for the catalog's views live in `apps/catalog/tests/views-helpers.ts`; add
  to it rather than copying a helper into a spec. A new single-purpose test needs a sentence in
  the PR on why no general check covers it. Judgment.
- **A test a PR relies on runs in CI** (the jobs in `.github/workflows`). If it doesn't, the PR
  says so and pastes the local run. Judgment.
- **A PR does only what its issue asks.** Tuning or cleanup you notice along the way gets its own
  issue. Judgment.
- **Names grow with scope.** Single letters (`i`, `el`, `r`) only in a scope a few lines long.
  Judgment.
- **Fix at the lowest rung** of the fix ladder: the code's shape or a component, then a type, then
  a lint or a shared test, then a written rule. See
  [docs/process.md](docs/process.md#the-fix-ladder). Judgment.
