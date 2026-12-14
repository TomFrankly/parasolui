---
title: Taking updates
summary: Your copy is yours. Pull in fixes from Parasol UI when you want them, and update its libraries on your own schedule.
status: ready
---

Parasol UI isn't a dependency you install. You copy the repo, build your app in it, and change the kit's code wherever your app needs it. Nothing updates under you, and nothing waits on a release from here.

That leaves two kinds of updates, and both are up to you.

## Updates to Parasol UI

When Parasol UI fixes a bug or adds a part you want, bring that change into your copy. You have two ways to do it.

**Ask your agent to pick out the changes.** Point it at the repo's history since your copy was made and ask for the changes that matter to your app. For example:

```text
My app started from Parasol UI at commit <sha>. Read the commits on
github.com/TomFrankly/parasolui since then, list the ones that touch
parts my app uses, and apply the fixes I pick to my copy.
```

The agent can skip what you've replaced, and adapt a fix to code you've changed.

**Merge from the repo with git.** If you cloned the repo and kept its history, add it as a remote and merge:

```sh
git remote add parasol https://github.com/TomFrankly/parasolui.git
git fetch parasol
git merge parasol/main
```

The more you've changed the kit, the more conflicts a merge brings. Merging works best soon after you copy the repo, before your changes and the repo's drift apart.

Either way, run the checks afterward:

```sh
npm test
npm run check
npm run check:design
```

## Updates to the libraries under it

Your copy pins every direct dependency to an exact version, and `package-lock.json` pins the rest. Nothing changes until you change it.

- Turn on [Renovate](https://docs.renovatebot.com) for your copy. `renovate.json` comes with the repo, so each update arrives as a pull request at least 7 days after its release, and a person merges it.
- For a security fix in a library the kit uses, bump it in your root `package.json`. The kit's packages list their libraries as ranges, so they accept the fixed version without a change here.
- Install with `npm ci`, which installs exactly what the lockfile names.
