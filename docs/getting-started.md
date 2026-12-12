# Getting started

The supported way to build on Parasol UI is to fork or clone this repo and add your app as a folder
in `apps/`. The kit's packages aren't on the npm registry, and the repo's workspaces link the local
copies into every app. [apps/starter](../apps/starter) is the smallest app on the kit, wired the way a
new app should be: copy it and change it.

## Run the starter

You need Node 24 or later.

```sh
git clone https://github.com/TomFrankly/parasolui.git   # or your fork
cd parasolui
npm ci
npm run dev -w starter                                    # http://localhost:5345
```

It shows each piece a new app keeps:

- `DesktopShell` with a `Sidebar` of two pages, and Settings and the `ThemeMenu` pinned in its footer;
  on a phone the sidebar is a `SidebarDrawer`, opened from the menu button `PageHeader` shows there.
- A Settings dialog (⌘,) with an Appearance page, where the theme is picked: `SettingsDialog` and
  `AppearanceSettings`, in `apps/starter/src/Settings.svelte`.
- The theme from `createTheme`, put on the page before it paints, so a reload doesn't flash.
- One `Toaster` and one `CommandPalette` (⌘K) in the shell's overlay. The palette lists the commands in
  an `ActionRegistry`, and the window's keydown runs their shortcuts.
- The kit's icon set, registered so no icon is fetched.
- A plain page: a `PageHeader` over an `EmptyState`.

## Make your app

1. Copy `apps/starter` to a folder of your own in `apps/`, without its `dist` folder (the build's
   output, there once you've run `npm run build -w starter`):

   ```sh
   cp -R apps/starter apps/my-app
   rm -rf apps/my-app/dist
   ```

2. In the copy, before you run `npm install`, change:
   - `name` in its `package.json` (it's the workspace name: `npm run dev -w <name>`), and its
     `description`;
   - the port in its `vite.config.ts`, to one no other app uses (below);
   - `APP_KEY` in its `theme-options.ts`, so two apps don't share a saved theme or look;
   - the `<title>` in its `index.html` and the sidebar's `title` in its `App.svelte`.
3. Run `npm install` once, which adds the new workspace to `package-lock.json`. After that,
   `npm ci` installs it like the rest.

To find a free port, list the ones the repo's apps already use, then check that nothing else on your
computer is listening on the one you pick (macOS and Linux; no output means it's free):

```sh
grep -n "port:" apps/*/vite.config.ts
lsof -nP -iTCP:5350 -sTCP:LISTEN
```

The apps set `strictPort`, so if the port is taken after all, `npm run dev` stops with an error
instead of moving to another one.

## Settings

The starter's sidebar keeps the app's pages at the top and Settings and Theme at its foot, in the
Sidebar's `footer` snippet. Add your pages to the top list (`PAGES` in `App.svelte`) and your settings
to Settings, not to the sidebar: Settings stays at the foot in a rail and in the phone's drawer.

`apps/starter/src/Settings.svelte` is the whole Settings dialog. To add a page, add it to
`SETTINGS_PAGES` there (the palette gets an action for it too) and draw it in `content`, as a column of
`SettingRow`s with a `Select` or a `Switch` at the end of each. The
[Settings recipe](../packages/ui/RECIPES.md#settings) explains each piece.

## Adding a data view

A table, list, gallery, board or calendar over your rows is `ViewHost`, from `@parasolui/views`.

1. Add the views and the editor they use to the app's `package.json`, then run `npm install`:

   ```json
   "dependencies": {
   	"@parasolui/editor": "*",
   	"@parasolui/tokens": "*",
   	"@parasolui/ui": "*",
   	"@parasolui/views": "*"
   }
   ```

2. Import the views' stylesheet in `app.css`, after `parasol.css`:

   ```css
   @import 'tailwindcss' source('.');
   @import '@parasolui/ui/styles/parasol.css';
   @import '@parasolui/views/styles/views.css';
   ```

   Leave it out and `ViewHost` still draws, but partly unstyled: its toolbar's panels (Filter, Sort),
   a row's page text and drag and drop have no styles, and Tailwind doesn't build the classes only
   the views use. The stylesheet points Tailwind at the views' source and brings the editor's styles.
3. Follow the [views quick start](../packages/views/README.md#quick-start): a `MemorySource` with
   typed properties, saved views and one `<ViewHost>`.

A property's type is one of `text`, `number`, `date`, `choice`, `multi`, `checkbox`, `url`, `image` and
`ref` (`FieldType` in `packages/views/src/core/model.ts`). There is no rating type. Store a rating as
a `number`; to draw it as stars and edit it with a star picker, give it a kind of your own with
`fieldKinds` (`kind: 'rating'` on the field, the registry passed to `new MemorySource(fields, rows,
{ kinds })`). The header of `packages/views/src/core/kinds.ts` says what a kind can change, and the
catalog's example, `apps/catalog/src/examples/part/fieldkinds.svelte`, has a Rating kind with its
cell and editor in `apps/catalog/src/example/kinds/`.

## What to build next

- [The views quick start](../packages/views/README.md#quick-start), then the rest of that README:
  several collections, links between them, a page for each row.
- [Recipes](../packages/ui/RECIPES.md): whole examples of the shell, Settings, a list beside its
  detail, a chat and the menus.
- [COMPONENTS.md](../packages/ui/COMPONENTS.md): every part and its props.
- The catalog (`npm run dev`, http://localhost:5330) has a live example of each part.

The root `tsconfig.json` already includes `apps/*/src`, so `npm run check` type-checks your app with
the rest of the repo.

## Packages

An app lists the kit packages it imports as `"*"` dependencies, and the workspaces link them:

| Package | What it is | The app also lists |
|---|---|---|
| `@parasolui/ui` | The components, the desktop shell, actions, theme, toasts, icons | `@parasolui/tokens` |
| `@parasolui/views` | Data views: table, list, gallery, board, calendar | `@parasolui/editor` |
| `@parasolui/editor` | The rich-text page editor | |
| `@parasolui/tree` | A tree of pages and folders | |
| `@parasolui/formula` | A formula language and its editor | |
| `@parasolui/markup` | Markup mode for a dev build, with its own Vite plugin | |

The tools (Vite, Svelte, Tailwind, TypeScript, svelte-check) and the libraries the kit expects
(`bits-ui`, `@iconify/svelte`, `tailwind-variants` and the rest) are in the root `package.json`, so an
app doesn't list them. An app lists only what it adds, pinned to an exact version, as
`apps/bench` does with `@iconify-json/lucide`.

## The Vite plugin

`apps/starter/vite.config.ts` has three plugins, in this order:

```ts
plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts', theme: THEME })]
```

`parasol()` comes from `@parasolui/ui/vite`. Its options:

- `icons`: the app's icon module. The kit's `ParasolIcon` imports `#app-icons`, and the plugin points
  that at this file. Left out, every icon is fetched from the Iconify API as it's drawn.
- `theme`: the same options the app gives `createTheme` (`key`, and `darkClass`, `fallback`,
  `pageColors` when it sets them). The plugin adds a script to the top of `index.html`'s `<head>`
  that puts the saved theme on the page, and fetches its file if it isn't Light or Dark, before the
  first frame. The starter keeps the options in one object (`apps/starter/src/theme-options.ts`) that both read,
  because a different `key` in each would boot one theme and then switch to another.
- `flourishes`: `{ id: true | false }` turns one of the kit's flourishes on or off for this app.
- `directImports`: on the dev server, an import from an index (`@parasolui/ui/desktop`) is served as
  imports of each part's own file, so a page loads faster. On by default; `'always'` does it in a
  build too, for an app that splits its chunks by hand (`apps/catalog` does).

## CSS and Tailwind

The app has one stylesheet, `apps/starter/src/app.css`, imported first by `apps/starter/src/main.ts`:

```css
@import 'tailwindcss' source('.');
@import '@parasolui/ui/styles/parasol.css';
```

Tailwind 4 runs through `@tailwindcss/vite`; there is no `tailwind.config`. `source('.')` makes it
scan the app's folder for classes, and the kit's stylesheets add their own sources with `@source`,
so the classes the kit's components use are built too.

`parasol.css` is everything the kit needs: the tokens for Light and Dark (another theme loads when
it's chosen), the components' rules, the categorical hues, scrollbars, the focus ring and the font.
Import it after Tailwind.

- An app with data views adds `@import '@parasolui/views/styles/views.css';` after it. It brings
  the editor's styles too.
- An app with the editor but no data views adds `@import '@parasolui/editor/styles/editor.css';`.
- An app that wants every theme's tokens up front imports `@parasolui/ui/styles/parasol-all-themes.css`
  in place of `parasol.css`.

## Icons

Icons are drawn by name (`lucide:house`) through Iconify. The kit ships a base set of about 370,
mostly Lucide, at `@parasolui/ui/icons/base.json`: every icon the kit's own parts draw is in it.
`apps/starter/src/app-icons.ts` registers the whole set with `addIcon` and merges its names into
the global `ParasolIconNames`, so the kit's `icon` props take only registered names and svelte-check
catches a misspelled one. (In this repo the list is shared by every app in `apps/`, so it holds the
names any of them register.)

A name that isn't registered still draws: `@iconify/svelte` fetches it from the Iconify API
(`api.iconify.design`) the first time it's shown. That needs the network and a Content Security
Policy that allows it, and the icon appears a moment late. To ship an icon the base set doesn't
have, register its data in `apps/starter/src/app-icons.ts` too:

1. Add `@iconify-json/lucide` (or another set) to the app's `devDependencies`, pinned.
2. Copy the icons you use into a small JSON file and register each one, as `apps/bench` does:
   `apps/bench/src/app-icon-names.ts` lists the names, and its test `apps/bench/src/app-icons.test.ts`
   writes their data to `apps/bench/src/data/lucide-extra.json`. Importing the whole set instead
   would put every icon in the app's bundle.
3. Add the names to `AppIconName`, so the kit's props take them.

## TypeScript

The repo pins TypeScript 5.9 and svelte-check 4, which accepts TypeScript 5 or 6 but not 7. Write
components in Svelte 5 runes with `<script lang="ts">`. `npm run check` runs svelte-check over the
packages and every app.

## Before you call it done

```sh
npm test
npm run check
npm run check:design
npm run build -w starter      # your app's build
```

`npm run check:design` runs `parasol-check`, which holds the app to the
[design rules](design-rules.md) too. The build may print "Some chunks are larger than 500 kB after
minification": that's a warning, and the build still succeeds.

## An app outside the repo

This isn't the supported setup: you take on what the repo's workspaces do for you. If you need it,
this is what a copy of the starter needs, checked by building it from `npm pack` tarballs of the
packages:

- **The packages, from your clone.** Install them from tarballs (`npm pack -w packages/ui` and so on)
  or `file:` paths. `@parasolui/ui` needs `@parasolui/tokens`, `@parasolui/sources` and
  `@parasolui/uploads` beside it (its peer dependencies), and `@parasolui/views` also needs
  `@parasolui/editor`, which needs `@parasolui/tree`. npm fails with a 404 for any of them you leave out.
- **The peer dependencies.** Each package's `package.json` lists them: for `@parasolui/ui`, `svelte`,
  `bits-ui`, `@iconify/svelte`, `@internationalized/date`, `clsx`, `tailwind-merge`,
  `tailwind-variants` and `tw-animate-css`. npm installs peers on its own; pin them to the versions
  in this repo's root `package.json`, which is what the kit is tested with. Add the tools as
  devDependencies: `vite`, `@sveltejs/vite-plugin-svelte`, `tailwindcss`, `@tailwindcss/vite`,
  `typescript` 5 or 6, `svelte-check`, `@tsconfig/svelte` and `@types/node`.
- **`optimizeDeps.exclude`.** The packages ship their TypeScript source, and Vite's dependency
  optimizer can't read it, so the dev server fails with "Unexpected token" in a `.svelte.ts` file.
  Exclude every `@parasolui/*` package in `vite.config.ts`:

  ```ts
  optimizeDeps: { exclude: ['@parasolui/ui', '@parasolui/tokens', '@parasolui/sources', '@parasolui/uploads'] },
  ```

  Inside the repo the packages are linked, and Vite doesn't optimize linked packages, so the apps
  here don't need it. A build doesn't use the optimizer either.
- **Types.** svelte-check reads the kit's source in `node_modules`, and three things there need help:
  - `__PARASOL_FLOURISH_DEFAULTS__`, which the Vite plugin defines: declare it in a `.d.ts` in `src`,
    as this repo's `global.d.ts` does:

    ```ts
    declare const __PARASOL_FLOURISH_DEFAULTS__: Record<string, boolean> | undefined
    ```

  - `@parasolui/ui/vite` and `theme-boot.mjs` are JavaScript with JSDoc types. Set `"allowJs": true`
    and `"maxNodeModuleJsDepth": 2` in `tsconfig.json` so TypeScript reads their types.
  - `vite.config.ts` reads `process.env`: add `@types/node` and `"node"` to `types`.
