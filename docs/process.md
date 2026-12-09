# How we work

The process for every change to Parasol UI, by anyone: Thomas, a contributor, or an agent. Each
repo's `AGENTS.md` links here and adds only its own rules.

## The loop

1. **An issue.** It says what's wrong or wanted and what "done" looks like. A fix an agent can
   check in minutes may skip the issue and go straight to a PR.
2. **A worktree and a branch.** Each change is made in its own worktree, on a branch named for
   its issue (`fix/12-gate-matcher`, `docs/15-process`).
3. **One PR per issue.** Five small PRs beat one big one. The PR template asks for What, Why,
   Evidence and Risk; fill in every section.
4. **Evidence.** Test output, and for anything visible, a screenshot from a check that actually
   ran the app. "It should work" isn't evidence.
5. **CI, then a review by someone who didn't write it.** The agent that wrote a PR never reviews
   it. The reviewer reads the diff without being told what to conclude.
6. **Thomas reviews by risk and squash-merges.** He reads closely: dependencies, workflows,
   publishing, anything that runs with secrets. He skims: UI.
7. **No auto-merge.** It may be earned later, one kind of change at a time.

## Bugs come with a failing test

Every bug fix adds a test that fails without the fix and passes with it. The PR shows both runs.
If a test truly can't be written (a timing issue no test can reproduce), the PR says why.

## The fix ladder

When a review comment or an agent mistake comes up a second time, stop fixing it by hand. Fix it
at the highest step that works:

1. **Change the code's shape** so the mistake can't be written: a narrower API, one component
   instead of two that drift apart, deleting the old way.
2. **A type** that makes the wrong thing fail to compile.
3. **A check:** a `parasol-check` rule, a test, or a CI gate.
4. **A written rule:** a line in `AGENTS.md`, or a skill.
5. **Human review**, as the last resort.

The PR that fixes it says which step it used under **Prevention**. Steps 1 to 3 are checked by
tools on every PR. Steps 4 and 5 rely on judgment, so a written rule should later get an eval
that shows it changes what agents do.

## Rules are checked or judged

Every rule in an `AGENTS.md` says how it's enforced: **checked by** a named tool, or
**judgment**. A judgment rule is a candidate for the fix ladder: if a tool could decide it, it
should move up.

## Dependencies

Every dependency is pinned to an exact version and installs without scripts (`.npmrc`). New
versions arrive only as Renovate PRs, at least 7 days after release, merged by a person. Adding a
dependency is a big ask: say why in the PR, and prefer packages that are widely used, maintained
and have no install scripts.

## Releases

Releases run from `release.yml` when a GitHub release is published. The `npm` environment waits
for Thomas's approval, and packages publish with provenance through trusted publishing; there is
no npm token.
