# How we work

How every change to Parasol UI gets made, by the maintainer, a contributor or an agent. The
repo's own rules are in [AGENTS.md](../AGENTS.md).

## The loop

1. **An issue.** It says what's wrong or wanted and what "done" looks like. A small fix whose
   test or screenshot proves it can skip the issue and go straight to a PR.
2. **A branch.** Name it for its issue (`fix/12-gate-matcher`, `docs/15-process`). Agents work
   in their own git worktree so changes never mix.
3. **One PR per issue, and small issues.** If a change touches several unrelated things, split
   the issue first.
4. **Evidence.** Fill in What, Why, Evidence and Risk in the PR template. Evidence is test
   output, and for anything visible, a screenshot from a check that actually ran the app.
5. **CI, then a review by someone who didn't write it.** The agent that wrote a PR never reviews
   it. The reviewer reads the diff without being told what to conclude, and checks what
   [Review](#review) lists.
6. **The maintainer reviews by risk and squash-merges.** Dependencies, workflows, publishing and
   anything that runs with secrets get a close read. UI changes get a lighter one.
7. **No auto-merge.** It's off for the repo. It may be turned on later for one kind of change at
   a time.

## Bugs come with a failing test

Every bug fix adds a test that fails without the fix and passes with it. The PR shows both runs.
If a test truly can't be written (a timing issue no test can reproduce), the PR says why.

To get the run without the fix, never use `git stash`: the stash list is shared by every worktree
of the repo, so with several agents at work one agent's `stash pop` can apply another's changes.
The repo's Claude Code hook blocks it. Instead, either:

- **Run the test in a throwaway worktree of the base.** Copy the new test in and run it there:
  `git worktree add ../scratch origin/main`, then `git worktree remove ../scratch` when done.
- **Set the fix aside as a patch.** `git diff -- <fixed files> > /tmp/fix.patch`, then
  `git apply -R /tmp/fix.patch`, run the test, and `git apply /tmp/fix.patch` to bring it back.

## Fixes are invariants

A fix states an invariant ("a group heading never covers the row below it") and makes it true.
It doesn't describe the mistake. Write the issue that way from the start: the templates ask for
the **Invariant** (what must always be true) and **Where it's enforced**. The rules, each marked
checked, warned or judged, are in [AGENTS.md](../AGENTS.md#fixes-are-invariants); in short:

- **No history in code.** No code, comment, test name or UI text mentions the wrong value, the
  old behavior, or an issue or PR number. The history lives in the issue, the PR and the commit
  message, and `git blame` leads there from any line. Another project's issue (an upstream bug
  the code works around) is linked in full, `https://github.com/owner/repo/issues/N`.
- **One-line comments.** A comment says a non-obvious why. It doesn't restate the code or a test,
  or tell how the code got there. A longer block is only for a module's or an API's doc.
- **No magic numbers.** A number gets a name, is read from its source of truth (a size from the
  layout or the CSS), or goes. A comment explaining it isn't a fix.
- **Tests check classes, not incidents.** Prefer extending a shared sweep or a lint over a new
  spec file: `sweepBar` (`packages/checks/src/bar-sweep.mjs`, run on the catalog's toolbars by
  `apps/catalog/tests/bar-sweep.spec.ts`) checks a bar stays one line with nothing cut off or
  overlapping at every width. The failing test a bug needs is usually one more case in a sweep.
  Catalog view helpers live in `apps/catalog/tests/views-helpers.ts`.
- **Tests that count run in CI** (the jobs in `.github/workflows`). If a test the PR relies on
  doesn't, the PR says so and pastes the local run.
- **One issue per PR.** Unrelated tuning gets its own issue.
- **Names grow with scope.** A single letter (`i`, `el`, `r`) only in a scope a few lines long;
  a name read far from where it's set says what it holds.

`parasol-check` fails a run on `comment-history`, and warns about `long-comment` and
`css-size-in-js` in what a change adds: the Claude Code edit hook shows them after each edit, and
CI's "Warnings in what this pull request adds" step annotates them on the pull request without
failing it (`parasol-check . --changed origin/main --warnings` shows the same locally). The rest
is for the reviewer.

## The fix ladder

When a review comment or an agent mistake comes up a second time, stop fixing it by hand. Fix it
at the highest step that works:

1. **Change the code's shape** so the mistake can't be written: a narrower API, one component
   instead of two that drift apart, deleting the old way.
2. **A type** that makes the wrong thing fail to compile.
3. **A check:** a `parasol-check` rule, a test, or a CI gate.
4. **A written rule:** a line in `AGENTS.md`, or a skill.
5. **Human review**, as the last resort.

The PR that fixes it says which step it used under **Prevention**. Steps 1 to 3 leave nothing to
remember: the mistake can't be written, or CI fails on it. Steps 4 and 5 rely on judgment, so a
written rule should later get an eval that shows it changes what agents do.

## Review

The reviewer reads the diff cold and checks, besides whether it works. Flag the PR when:

- **Scope.** The diff changes anything its issue didn't ask for (a retuned constant, a renamed
  helper, a drive-by cleanup). Ask for its own issue.
- **The invariant.** The PR's **Invariant** line is missing, or describes the bug rather than
  what must stay true, or the change patches one case when a component, type or lint lower on
  the fix ladder would cover the class.
- **History in code.** A comment, test name or UI text names an issue or PR, an old value or old
  behavior ("was", "used to", "before the fix", "no longer"). CI catches the numbers and "used
  to be"; the reviewer catches the rest.
- **Comments.** A comment is more than a line, restates the code, or restates what a test
  enforces. The CI warnings step lists the long ones.
- **Magic numbers.** A literal size or timing in script, or a number a comment has to explain.
  It should be named, read from the layout or the CSS, or deleted. CI warns about px in script.
- **Tests.** A new spec file that could have been a case in `sweepBar`
  (`packages/checks/src/bar-sweep.mjs`) or a lint, without the PR's reason; a helper copied into
  a spec instead of `apps/catalog/tests/views-helpers.ts`; a test the PR relies on that CI
  doesn't run, without the PR saying so.
- **Names.** A single letter, or a vague name, read outside a few lines.

## Rules are checked or judged

Every rule in `AGENTS.md` says how it's enforced: **checked by** a tool that fails CI, **warned
by** a tool that only reports, or **judgment**. A warned or judged rule is a candidate for the fix
ladder: if a tool could decide it, it should move up.

## Dependencies

Direct dependencies are pinned to exact versions, and nothing installs with scripts (`.npmrc`).
New versions arrive only as Renovate PRs, merged by a person, at least 7 days after release.
Security fixes skip the 7-day wait. Adding a dependency is a big ask: say why in the PR, and
prefer packages that are widely used, maintained and have no install scripts.

## Releases

Releases run from `release.yml` when a GitHub release is published. The `npm` environment waits
for the maintainer's approval, and packages publish with provenance through trusted publishing;
there is no npm token.
