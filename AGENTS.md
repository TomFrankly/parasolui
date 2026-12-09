# Parasol UI: agent instructions

How we work is in [docs/process.md](docs/process.md): the PR loop, the fix ladder, and failing
tests for bugs. Read it before opening a PR. This file lists only this repo's rules.

Each rule says how it's enforced. **Checked by** names the tool that fails when the rule is
broken. **Judgment** means no tool checks it yet; those are the ones to move up the fix ladder.

## Before a PR

Run `npm test`, `npm run check` and `npm run check:design`. All three must pass. CI runs the same.

## Rules

- **Every part has a unit test, a catalog example and an ARIA snapshot**, or an exemption with a
  reason and an issue in `apps/catalog/tests/coverage-known.json`. Checked by:
  `npm run check:coverage`.
- **Follow the design rules** in `docs/design-rules.md`. Checked by: `parasol-check` for the
  rules a script can catch; judgment for the rest.
- **Design tokens are built, not hand-edited.** Change the source and run `npm run tokens`.
  Checked by: `npm run tokens:check`.
- **UI text and docs use US spelling.** Checked by: `parasol-check` (spelling).
- **Use the names other apps use** for controls and settings. Checked by: `parasol-check`
  (`names.mjs`) for names already corrected; judgment for new ones.
- **Types check.** Checked by: `npm run check` (svelte-check).
- **Dependencies are pinned exactly, with no install scripts.** Checked by: `.npmrc` and `npm ci`
  in CI.
- **GitHub Actions are pinned by commit SHA.** Checked by: the repo's Actions setting, which
  refuses unpinned actions.
- **Svelte 5 runes, TypeScript, tabs.** Judgment.
- **Write plainly**, without the patterns in Wikipedia's "Signs of AI writing". Judgment.
- **One PR per issue; the agent that wrote a PR doesn't review it.** Judgment.
- **Never merge a PR or push to `main`.** Checked by: the `main` ruleset (changes only through a
  PR, CI must pass, squash only). Merging is Thomas's.
