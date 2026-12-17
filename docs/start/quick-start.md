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

- A `DesktopShell` with a `Sidebar` of two pages and the `ThemeMenu` in its footer. On a phone the sidebar is a `SidebarDrawer`.
- The theme, put on the page before it paints, so a reload doesn't flash.
- One `Toaster` and one `CommandPalette` (⌘K), which lists the commands in an `ActionRegistry`.
- The kit's icons, registered so none is fetched while the app runs.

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
   rm -rf parasol/*/node_modules
   git -C ../parasolui rev-parse HEAD > parasol/kit-commit.txt
   ```

   Those six are what every app needs. An app with rich text or data views copies a few more:

   | Your app has | Copy                                       |
   | ------------ | ------------------------------------------ |
   | Any app      | tokens, ui, sources, uploads, tree, checks |
   | Rich text    | also editor                                |
   | Data views   | also views and editor                      |

   List each package you add in the `dependencies` of `package.json`, as `"@parasolui/views": "*"`. The starter's `package.json` makes every folder in `parasol/` a workspace, so npm links them.

3. Change the four things that make the app yours:
   - `name` in `package.json`;
   - `APP_KEY` in `theme-options.ts`, so the app doesn't share a saved theme with another;
   - the `<title>` in `index.html` and the sidebar's `title` in `App.svelte`;
   - the port in `vite.config.ts`, if something else already uses 5345.
4. Install it and run it:

   ```sh
   npm install
   npm run dev
   ```

The theme's options are one object that both the Vite plugin and the app read, so they can't disagree:

::file[apps/starter/src/theme-options.ts]

The Vite plugin reads them, with the app's icon module:

::file[apps/starter/vite.config.ts]

## Before you call it done

Run the app's checks and fix what they report:

```sh
npm run check
npm run check:design
npm run build
```

`npm run check` runs svelte-check over your app and the kit's source in `parasol/`. `npm run check:design` runs `parasol-check`, which reports where the code breaks one of the design rules and how to fix it. The build may warn that a chunk is larger than 500 kB, but it still succeeds.

## Take a newer kit

To update, replace each folder in `parasol/` with a fresh copy from the kit and write the new commit to `kit-commit.txt` in it. Then `git diff` shows what changed, including anything you changed in a part yourself, so you can carry your change over.
