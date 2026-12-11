# Parasol UI: agent instructions

This repo follows the agent loop: the issue → PR → review → merge loop, fixes as invariants, the
fix ladder and where a lesson goes. Read the `agent-loop` skill before starting an issue (the
plugin is turned on in `.claude/settings.json`), or
[its text](https://github.com/TomFrankly/skills/blob/main/plugins/agent-loop/skills/agent-loop/SKILL.md).
This file lists only Parasol UI's own rules, and wins where the two disagree. A rule that isn't
specific to Parasol UI goes to the shared home, not here.

Each rule says how it's enforced:

- **Checked by** names the tool that fails CI when the rule is broken.
- **Warned by** names a tool that reports it but doesn't fail CI.
- **Judgment** means no tool checks it. These are the rules to move up the fix ladder.

## Before a PR

Run `npm test`, `npm run check` and `npm run check:design`. All three must pass before you mark
a draft PR ready: CI skips drafts and starts only once a PR is ready. CI also runs
`npm audit signatures` and `npm audit --audit-level=high --omit=dev`, and the shared
`agent-check` on what the PR adds (`node <agent-loop plugin>/check/bin/agent-check.mjs --changed
origin/main` locally).

## Rules

- **Never `git stash`.** Checked by: this repo's own hook in `.claude/settings.json`
  (`packages/checks/hooks/no-git-stash.mjs`), kept beside the plugin's until every machine that
  works here has the plugin installed.

- **Design galleries and planning files live outside the repo.** Galleries, mockups and plans are
  made in the sibling folder `parasolui-design`, never in the repo or a worktree of it. Checked by:
  `agent-check` (`outside-repo`).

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
- **Svelte 5 runes, TypeScript, tabs.** Judgment.

## Tests

- **Tests check classes, not incidents.** Before a new spec file, extend a shared sweep or add a
  lint: `sweepBar` (`packages/checks/src/bar-sweep.mjs`, used by
  `apps/catalog/tests/bar-sweep.spec.ts`) for anything in a toolbar, or a `parasol-check` lint.
  Playwright helpers for the catalog's views live in `apps/catalog/tests/views-helpers.ts`; add
  to it rather than copying a helper into a spec. A new single-purpose test needs a sentence in
  the PR on why no general check covers it. Judgment.
- **A test a PR relies on runs in CI** (the jobs in `.github/workflows`). If it doesn't, the PR
  says so and pastes the local run. Judgment.

## Releases

Releases run from `release.yml` when a GitHub release is published. The `npm` environment waits
for the maintainer's approval, and packages publish with provenance through trusted publishing;
there is no npm token.
