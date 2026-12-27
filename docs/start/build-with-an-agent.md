---
title: Build with an agent
summary: Build an app on the kit with Claude Code or another coding agent, and send what it finds back to the kit.
status: ready
---

A coding agent can build an app on the kit from one prompt, if it sets the app up as the [Quick start](quick-start.md) does and checks its own work. This page explains what the prompt asks the agent to do and why, so you can follow along or adapt it.

## Start from the prompt

The kit's site has the prompt: switch the header to **Agent**, describe your app, and choose **Copy prompt**. Paste it into your agent, started in the folder where you keep your projects: the agent clones the kit there and makes the app's folder beside it. The prompt asks the agent to:

1. Copy the starter and the packages the app needs into a repo of its own, record the kit commit, rename the copy, and run the checks once before changing anything.
2. Keep a build log.
3. Wire in the kit: the Vite plugin, the stylesheet and the icons. If the app keeps its data on the device, turn on the plugin's [`offline` setting](../guides/offline.md), so the app loads with no network. Save so that nobody loses what they made: a change that can't be saved is said, old data is carried over to a new version, and data kept only in the browser can be exported.
4. Lay out the window with one `DesktopShell`, in the layout you describe or the one the app you name is known for, and lay it out for phones from the start if the app should work on them. [Lay out the app](../guides/app-layout.md) shows the options, with a sentence for each to put in your description.
5. Use the kit's parts, looked up in `COMPONENTS.md`, before writing its own.
6. Follow the [design rules](../design-rules.md).
7. Test and check each change.
8. Fix the kit in `parasol/` when a part is wrong, and send the fixes back.
9. Take a newer kit with `npm run kit:sync`.

## Where the agent looks things up

Point the agent at these before it writes code. The prompt names them too.

- The docs index, `index.md`, lists every page of these docs as Markdown, starting with this one.
- `packages/ui/COMPONENTS.md` lists every part the kit exports, its import path and what it's for.
- `packages/ui/RECIPES.md` has whole screens: the shell, Settings, a list beside its detail, a chat and the menus.
- `npm run catalog -- find <words>`, in the kit's clone, searches the catalog's components, rules, themes and tokens.
- `docs/design-rules.md` lists the numbered design rules, and `parasol-check explain <lint>` gives the rule behind a finding.

## Keep a build log

Ask the agent to write `build-log.md` in the app's `docs` folder as it goes: a section for each step, with what it does, the kit docs and files it leaned on, the files it touched, and every snag. Each snag gets a tag:

- `docs gap`: the docs didn't say what it needed, or said it wrong.
- `kit bug`: the kit's code did the wrong thing.
- `setup problem`: tooling, install or configuration got in the way.

A snag names its file and line, and the fix if the agent knows it. The log is how you review the agent's work a step at a time, and how the kit learns what to fix. [Parasol Writer](https://github.com/TomFrankly/parasol-writer), a Markdown notes app on the kit, was built this way, and its `build-log.md` shows what a log looks like after many rounds.

## Check each change

The agent runs the app's checks before it calls a change done, and fixes what they report:

```sh
npm run check
npm run check:design
npm test
npm run build
```

`npx parasol-check --changed` checks only what changed since the last commit, which is quicker while it works. A finding is fixed in the code, not by turning the lint off. Then the agent runs the app and uses it: every screen, ⌘K, the keyboard alone, a light and a dark theme, and for a phone app, a 393px window with touch. [Project setup](project-setup.md#tests) says how to add browser tests with Playwright.

## Send fixes back to the kit

When the agent finds a kit bug, it fixes it in `parasol/` and gives the fix a number in the build log. Those fixes go back to the kit as an issue or a pull request, as [Project setup](project-setup.md#send-a-fix-back-to-the-kit) describes, with the docs gaps beside them. When the kit has taken them, `npm run kit:sync` brings them back as the kit's own, and the app's copy matches the kit again.
