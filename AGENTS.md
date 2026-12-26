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

- **`git stash` is blocked** here by the repo's own hook too (`packages/checks/hooks/no-git-stash.mjs`
  in `.claude/settings.json`), for machines without the plugin. Checked by: the hook.
- **Galleries, mockups and plans go in the sibling folder `parasolui-design`**, never in the repo.
  Checked by: `agent-check` (`outside-repo`).
- **The repo never names the owner's other projects**, in code, comments, docs, tests or
  commits: describe the behavior itself instead of the app it came from. The list of names is
  private and never goes in the repo: CI reads it from the `PRIVATE_WORDS` secret, and a laptop
  from `~/.config/private-words.txt`. Checked by: `npm run check:private` (in `check:design`), which
  prints the file and line but never the word.
- **Every part has a unit test, a catalog example and an ARIA snapshot** (once it has an example),
  or an exemption in `apps/catalog/tests/coverage-known.json` with a reason; a `todo` exemption
  names its issue in `task`. Checked by: `npm run check:coverage`.
- **A new part is listed in `packages/ui/COMPONENTS.md`.** Checked by:
  `packages/ui/src/components.test.ts` (`npm test`), which fails on an export the list doesn't name.
- **A change to a component keeps its catalog example working.** Checked by: the required
  `e2e-smoke` check, whose a11y and smoke specs open every example on each ready PR. The other
  Playwright specs run on `main` and on a PR labeled `full-e2e`.
- **Follow the design rules** in `docs/design-rules.md`. Checked by: `parasol-check` for the
  lints at error level; warned by it for the rest; judgment for rules no lint covers.
  `parasol-check explain <lint>` gives a lint's rule and fix.
- **Picking one option from a menu closes it** (design rule 80). Checked by: `parasol-check`
  (`single-choice-menu`) and the kit's `choice-rows.test.ts`.
- **Menus are as wide as their widest option** (design rule 115). Checked by: `parasol-check`
  (`menu-width`). `apps/catalog/tests/menu-fit.spec.ts` also measures them, on `main` and with
  `full-e2e`.
- **Don't raise the `parasol-check` baseline, turn a lint off or add a file to `allow`** to get a
  run to pass. Fix the code; a real exception gets a `<lint>-ok: <reason>` comment on the line
  (listed in `packages/checks/src/lints.mjs`). Judgment.
- **Design tokens are built, not hand-edited.** Change the source and run `npm run tokens`.
  Checked by: `npm run tokens:check`.
- **The catalog's data is built, not hand-edited.** `apps/catalog/src/data` comes from the docs
  and code (design rules, `COMPONENTS.md`, themes, lints): after changing any of them, run
  `npm run catalog:data` and commit what it writes. Checked by: `npm run check:design`
  (`check:data`).
- **Component props are generated: run `npm run props` after changing a component's props.**
  `apps/docs/src/props` comes from each public component's `$props()` type, with descriptions from
  the comment on each prop. No hand edits. Every public prop needs a `/** … */` comment: one with
  none fails `check:props` (`node apps/docs/scripts/props.mjs --missing` lists them). Checked by:
  `npm run check:design` (`check:props`).
- **Apps copy the kit.** An app lives in a repo of its own with the kit's packages copied into
  `parasol/` and the kit commit beside them in `kit-commit.txt`; setup text (docs, README, the site's
  agent prompt, the chat demo) describes that, not a fork. `apps/starter` must still install, run,
  type-check and pass `parasol-check` when copied out this way, so it lists every package and
  library the kit's packages expect, at the root's versions. Checked by:
  `packages/checks/repo.test.ts` for the starter's dependencies; judgment for the text.
- **Docs pages live in `docs/`, listed in `docs/nav.json`** (folders `start`, `guides`,
  `components`, `design-system`), with front matter `title`, `summary`, `status` (`ready`, `draft` or
  `stub`) and optional `parts:` and `code:`. Only `ready` pages are built; the dev server
  (`npm run dev -w docs`) shows them all. Every listed page has its file, every page file is listed,
  every `parts:` name is in `COMPONENTS.md`, every `::example[part:x]` is a catalog example, every
  `::file[path#region]` resolves, and every link, anchor and picture exists. Checked by:
  `npm run check:docs` (in `check:design`).
- **Show code in a docs page with `::file[path#region]`, not a pasted copy**, so it can't drift
  from the file; mark the region in the file with `// #region name` and `// #endregion`. A short
  command or a snippet no file holds can be a code block. Judgment.
- **The agents' index, `index.md`, is built from `docs/nav.json` by every build**, so its list of
  pages can't go stale. A PR that changes what an agent should read first (a new starting page, a
  moved reference file) updates the words above the list in `agentsIndex`
  (`apps/docs/scripts/docs-source.mjs`). Checked by: `apps/docs/src/agents-index.test.ts` for the
  list; judgment for the words.
- **A screenshot in a docs page is 2×**, taken with `npm run shot -w docs -- <url>
  docs/images/<page>/<name>@2x.png` (twice the viewport's pixels, named `@2x` so the page shows it
  at half and it stays sharp on a Retina screen). Judgment.
- **A docs page is written the way the editor writes Markdown**, so a save in edit mode changes
  only what was edited (tables padded to their widest cell, for one). Checked by:
  `apps/docs/src/roundtrip.test.ts` (`npm test`).
- **The All components page is generated from `packages/ui/COMPONENTS.md`**; change that file,
  not the page. Checked by: `check:docs`, which fails if that page has a file in `docs/components/`.
- **UI text uses US spelling.** Warned by: `parasol-check` (`us-spelling`). Docs and Markdown:
  judgment.
- **Use the names other apps use** for controls and settings. Warned by: `parasol-check`
  (`label-standard`, from `packages/checks/src/names.mjs`) for names already corrected; judgment
  for new ones.
- **Types check.** Checked by: `npm run check` (svelte-check).
- **No package runs install scripts.** Checked by: `.npmrc` and `npm ci --ignore-scripts` in CI.
- **Direct and dev dependencies are exact versions; peer dependencies are ranges.** Checked by:
  `packages/checks/repo.test.ts`.
- **Svelte 5 runes, TypeScript in every `<script>`, tabs for indentation.** Checked by:
  `packages/checks/repo.test.ts`.
- **GitHub Actions are pinned by commit SHA.** Checked by: the repo's Actions setting.
- **Nothing is pushed to `main` directly.** Checked by: the `main` ruleset (a PR whose `check` and
  `e2e-smoke` pass, squash only).

## Tests

- **A unit test finishes well inside its time limit**, so a busy CI machine can't fail it: count
  the work done instead of timing it, and make a slow test do less before giving it more time. Warned
  by: `npm test`, which lists at the end each test over half of its limit (`vitest-time-limits.ts`).
- **Extend a shared sweep before writing a new spec**: `sweepBar`
  (`packages/checks/src/bar-sweep.mjs`) for anything in a toolbar, or a `parasol-check` lint.
  Playwright helpers for the catalog's views live in `apps/catalog/tests/views-helpers.ts`; add
  to it rather than copying a helper into a spec. A new single-purpose test needs a sentence in
  the PR on why no general check covers it. Judgment.

## Releases

Releases run from `release.yml` when a GitHub release is published. The `npm` environment waits
for the maintainer's approval, and packages publish with provenance through trusted publishing;
there is no npm token.
