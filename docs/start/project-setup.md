---
title: Project setup
summary: What each file of an app on the kit does, how it's tested, and how its copy of the kit stays up to date.
code: [apps/starter]
status: ready
---

An app copied from the starter is set up to build, test and check itself, and to take a newer kit when you choose. This page explains each part of that setup, in the order you meet it.

## What's in the repo

An app on the kit has the starter's files at its top and the kit's packages beside them:

- `parasol/` holds the copy of each kit package the app uses, with `kit-commit.txt`, the kit commit they came from. The starter's `package.json` makes each folder a workspace, so `"@parasolui/ui": "*"` links the copy.
- `src/` is the app. `main.ts` loads `app.css`, then mounts `App.svelte`.
- `kit-sync.mjs`, in `scripts/`, takes a newer kit into `parasol/`, and prints the changes you've made to it.
- `.npmrc` pins each dependency to an exact version and turns off install scripts.
- `.gitignore` keeps dependencies, build and test output, env files, keys, logs and editor files out of git, which a public repo needs.

## The Vite plugin

`vite.config.ts` has three plugins, in this order: Svelte, Tailwind, then `parasol()` from `@parasolui/ui/vite`. Its options:

- `icons`: the app's icon module. The kit's `ParasolIcon` imports `#app-icons`, and the plugin points that at this file. Left out, every icon is fetched from the Iconify API as it's drawn.
- `theme`: the same options the app gives `createTheme`. The plugin adds a script to the top of `index.html`'s `<head>` that puts the saved theme on the page before the first frame. The starter keeps the options in `theme-options.ts`, which both read, because a different `key` in each would boot one theme and then switch to another.
- `flourishes`: `{ id: true | false }` turns one of the kit's flourishes on or off for this app.
- `offline`: `true` makes the built app load with no network after the first visit. Turn it on when the app keeps its data on the device, and leave it out otherwise. The app also calls `offline.start()`. [Work offline](../guides/offline.md) has the steps.
- `directImports`: on the dev server, an import from an index (`@parasolui/ui/desktop`) is served as imports of each part's own file, so a page loads faster. It's on by default.

The port is fixed with `strictPort`, so if it's taken, `npm run dev` stops with an error instead of moving to another one. Give each app a port of its own.

## The stylesheet

The app has one stylesheet, imported first by `main.ts`:

::file[apps/starter/src/app.css]

Tailwind 4 runs through `@tailwindcss/vite`, and there's no `tailwind.config`. `source('.')` makes it scan the app's folder, and the kit's stylesheets add their own sources, so the classes the kit's parts use are built too. `parasol.css` is everything the kit needs: the tokens for Light and Dark (another theme loads when it's chosen), the parts' rules, scrollbars, the focus ring and the font.

- An app that uses `@parasolui/views` (data views, or `PageShell` for a page) adds `@import '@parasolui/views/styles/views.css';` after it. It brings the editor's styles too.
- An app with the editor but not views adds `@import '@parasolui/editor/styles/editor.css';`.

Every color, size and space comes from the kit's [tokens](../design-tokens.md). `npm run check:design` reports a color literal or a raw size.

## Icons

Icons are drawn by name (`lucide:house`) through Iconify. The kit ships a base set of about 370, mostly Lucide, and every icon the kit's own parts draw is in it. `app-icons.ts` registers the whole set, so no icon is fetched while the app runs.

A name that isn't registered is fetched from the Iconify API the first time it's shown, so it draws late, needs the network and draws nothing offline. `ParasolIcon`'s `name` takes any string, so svelte-check doesn't catch one. To use an icon outside the base set:

1. Add `@iconify-json/lucide` (or another set) to the app's `devDependencies`, pinned.
2. Copy the icons you use into a small JSON file and register each one in `app-icons.ts`, as `apps/bench` does in `apps/bench/src/app-icons.ts`. Importing the whole set would put every icon in the app's bundle.

## What loads first

A person waits for everything the first screen imports. The kit already holds back the parts a view or a page shows later: the menus, the layouts it isn't using, the date panel, code highlighting and the pickers. Do the same with your app's own parts:

- Load a dialog or a panel with `lazy` from `@parasolui/ui/lazy`, and open it with `openLater`. The starter does this for Settings and the command palette, in `App.svelte`.
- Start that load before the click with `preload`, from the sidebar row's `prefetch`, or with `whenIdle` once the page has drawn. The part is then ready when the person asks for it.
- Import Markdown, export and import code inside the command that uses it, with `await import('@parasolui/editor/markdown')`.

To see what your app loads, run `npm run build`. It lists every file with its size after gzip.

## TypeScript

The starter pins TypeScript 5.9 and svelte-check 4, the versions the kit is tested with. `npm run check` type-checks the app and the kit's source in `parasol/`, with the kit's own settings in `tsconfig.json`. Write components in Svelte 5 runes with `<script lang="ts">`.

## Tests

The starter runs unit tests with Vitest. `npm test` runs every `*.test.ts` in `src/` and `scripts/`, and the Svelte plugin compiles runes, so a store in a `.svelte.ts` file can be tested:

::file[apps/starter/vitest.config.ts]

The kit's own tests in `parasol/` don't run here: some need a DOM library the starter doesn't have. They run in the kit's repo, so test a change you make to the kit through your app.

To test the app in a browser, add Playwright:

1. Add `@playwright/test` to `devDependencies`, at the version in the kit's `apps/catalog/package.json`, so the browsers it has already downloaded are used.
2. In `playwright.config.ts`, start the app on ports of its own, read from environment variables, so the tests can run beside your dev server or in a second checkout.
3. For a phone layout, use a phone's screen size, touch and user agent in Chromium. `devices['iPhone 15']` would switch to WebKit.

## Supported browsers

The kit follows Tailwind 4: Chrome or Edge 111, Firefox 128, Safari 16.4 or later. The starter's `build.target` is `'esnext'`, which leaves CSS nesting as written; that needs Chrome or Edge 120, Firefox 117 or Safari 17.2. To support the older browsers, remove `build.target` and the plugin picks a target for them.

## Change a part of the kit

When a part does the wrong thing, fix it in `parasol/`, so your app has the fix at once. Keep the change to what the fix needs, and write it down in the app, for example in a build log, with:

- what was wrong, and where (`Sidebar.svelte` in `parasol/ui/src/desktop/` is `packages/ui/src/desktop/Sidebar.svelte` in the kit);
- the fix;
- whether the app works around it instead of changing the kit.

Give each one a number, so a later note can say which ones the kit has taken.

## Send a fix back to the kit

A fix you keep only in `parasol/` has to be merged again each time you take a newer kit. Send it to the [kit's repo](https://github.com/TomFrankly/parasolui) instead:

1. Print every change you've made to `parasol/`, with the kit's paths:

   ```sh
   npm run kit:sync -- ../parasolui --diff > kit-fixes.patch
   ```

2. Open an issue that lists the fixes, each with its number, what was wrong, the file and the fix. Attach the patch, or open a pull request instead: in a branch of your clone at the commit in `kit-commit.txt`, `git apply kit-fixes.patch` makes the same changes in `packages/`.
3. Put a gap in the docs in the issue too, with what they should have said.

Read the kit's [CONTRIBUTING.md](../../CONTRIBUTING.md) before you open a pull request.

## Take a newer kit

Taking a newer kit is a three-way merge of each file the kit changed since the commit in `kit-commit.txt`. The starter's `kit-sync.mjs` does it:

1. Commit your work, so the sync is a change of its own.
2. Update your clone of the kit (`git -C ../parasolui pull`), then sync:

   ```sh
   npm run kit:sync -- ../parasolui
   ```

   A file you never changed is taken as the kit has it. A file you changed too is merged, and a conflict is left in the file with `<<<<<<<` markers for you to settle. To take a commit other than the clone's HEAD, put it after the clone's path. It syncs only the packages already in `parasol/`; to add one, copy it in first.

3. Run `npm install`, since a package's dependencies may have changed, then the checks, and use the app.
4. Note the sync where you keep the app's history: from which commit to which, and which of your fixes are now the kit's own. Once the kit has taken them all, `--diff` prints nothing.
