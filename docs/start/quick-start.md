---
title: Quick start
summary: Run the starter app, then copy it into an app of your own.
code: [apps/starter]
status: ready
---

The starter in `apps/starter` is the smallest app on the kit, set up the way a new app should be. Run it, then copy it.

## Run the starter

You need Node 24 or later.

```sh
git clone https://github.com/TomFrankly/parasolui.git
cd parasolui
npm ci
npm run dev -w starter
```

Open the address it prints (http://localhost:5345). The starter has each piece a new app keeps:

- A `DesktopShell` with a `Sidebar` of two pages, and Settings and the `ThemeMenu` in its footer. On a phone the sidebar is a `SidebarDrawer`.
- A Settings dialog (⌘,) with an Appearance page, in `Settings.svelte`. Its code loads when Settings is wanted, not with the first screen.
- The theme, put on the page before it paints, so a reload doesn't flash.
- One `Toaster` and one `CommandPalette` (⌘K), which lists the commands in an `ActionRegistry`.
- The kit's icons, registered so none is fetched while the app runs.
- Unit tests with Vitest, and `kit-sync.mjs` in `scripts/`, which takes a newer kit into the app's copy.

## Make your app

Your app lives in a repo of its own, with a copy of the kit's packages in a `parasol` folder. Nothing comes from npm, so you can change a part when your app needs it, and you take a newer kit when you choose.

1. Make a folder for the app beside your clone of the kit, and copy the starter into it:

   ```sh
   mkdir my-app && cd my-app && git init
   cp -R ../parasolui/apps/starter/. .
   ```

2. Copy the packages the app uses into `parasol/`, and write down the kit commit they came from:

   ```sh
   mkdir parasol
   cp -R ../parasolui/packages/{tokens,ui,sources,uploads,tree,checks} parasol/
   find parasol -name node_modules -prune -exec rm -rf {} +
   git -C ../parasolui rev-parse HEAD > parasol/kit-commit.txt
   ```

   Every app needs those six. An app with rich text, a page or data views copies more:

   | Your app has                                                            | Copy                                       |
   | ----------------------------------------------------------------------- | ------------------------------------------ |
   | Any app                                                                 | tokens, ui, sources, uploads, tree, checks |
   | Rich text (`PageEditor`)                                                | also editor                                |
   | A page with a title, outline or properties (`PageShell`), or data views | also views and editor                      |
   | Markup mode in its dev build                                            | also markup                                |

   `PageShell` is in the views package, so a notes app with no data views still copies views. List each package you add in the `dependencies` of `package.json`, as `"@parasolui/views": "*"`. The starter's `package.json` makes every folder in `parasol/` a workspace, so npm links them.

   The commit id in `kit-commit.txt` is 64 characters long, because the kit's repo uses SHA-256 ids.

3. Change what makes the app yours:
   - `name` in `package.json`;
   - `APP_KEY` in `theme-options.ts`, in `src/`, so the app doesn't share a saved theme with another;
   - the `<title>` in `index.html` and the sidebar's `title` in `App.svelte`;
   - the port in `vite.config.ts`, to one no other app on your computer uses.
4. Install it, run it, and commit the copy before you change anything, so every later change to `parasol/` shows in git:

   ```sh
   npm install
   npm run dev
   git add -A && git commit -m "The starter, with the kit's packages"
   ```

The theme's options are one object that both the Vite plugin and the app read, so they can't disagree:

::file[apps/starter/src/theme-options.ts]

The Vite plugin reads them, with the app's icon module:

::file[apps/starter/vite.config.ts]

[Project setup](project-setup.md) explains each file, how to take a newer kit and how to send a fix back.

## Before you call it done

Run the app's checks and fix what they report:

```sh
npm run check
npm run check:design
npm test
npm run build
```

`npm run check` runs svelte-check over your app and the kit's source in `parasol/`. `npm run check:design` runs `parasol-check`, which reports where the code breaks one of the design rules and how to fix it. The build may warn that a chunk is larger than 500 kB, but it still succeeds.
