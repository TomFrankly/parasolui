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

Make a copy of the starter for your app:

```sh
npm run new-app -- my-app
```

It copies `apps/starter` to a new folder in `apps/`, then changes the four things two apps can't share:

- `name` in its `package.json`, the name you run it by (`npm run dev -w my-app`);
- the port in its `vite.config.ts`, the first one no other app uses;
- `APP_KEY` in its `theme-options.ts`, so two apps don't share a saved theme;
- the `<title>` in its `index.html` and the sidebar's `title` in its `App.svelte` (`--title "My App"` sets it; otherwise it comes from the name).

Then it runs `npm install` once, to add the new app to `package-lock.json`. After that, `npm ci` installs it with the rest.

The kit's own code is in `packages/`, and it's yours to change too. When Parasol UI fixes something you want later, see [Taking updates](taking-updates.md).

The theme's options are one object that both the Vite plugin and the app read, so they can't disagree:

::file[apps/starter/src/theme-options.ts]

The Vite plugin reads them, with the app's icon module:

::file[apps/starter/vite.config.ts]

## Before you call it done

Run the repo's checks. They cover your app too, because the root `tsconfig.json` includes `apps/*/src`:

```sh
npm test
npm run check
npm run check:design
```

`npm run check:design` runs `parasol-check`, which reports where the code breaks one of the design rules and how to fix it.
