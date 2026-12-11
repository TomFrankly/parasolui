# Parasol UI

A kit for polished desktop-style web apps on Svelte 5: design tokens and themes, a component kit
on Bits UI, a desktop shell (sidebar, docked panes, command palette), data views, a block editor,
a formula language, and the design rules that keep them consistent, with a linter that checks them.

> **Status: early.** The packages are 0.x and their APIs will change. Issues and discussion are
> welcome; read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

**Fork or clone it.** The supported way to use the kit is to fork or clone this repo and build your
app in it. The packages aren't on npm today, and new versions aren't promised on any schedule, so
an app that depended on them would wait on releases here for updates to the libraries under the
kit. In your own copy, you take those updates yourself (see
[Dependencies and supply chain](#dependencies-and-supply-chain)).

## Packages

| Package | What it is |
|---|---|
| [`@parasolui/tokens`](packages/tokens) | Design tokens (DTCG JSON), every theme, and the generator that writes CSS and TS. |
| [`@parasolui/ui`](packages/ui) | The components (shadcn-svelte on Bits UI), the desktop shell, motion and behavior helpers. Every export is listed in [COMPONENTS.md](packages/ui/COMPONENTS.md). |
| [`@parasolui/views`](packages/views) | Data views: table, list, gallery, board and calendar over one data source, with filters, sorts, groups, selection, undo and a page for each row. `@parasolui/views/core` is plain TypeScript. |
| [`@parasolui/editor`](packages/editor) | A page of rich text on ProseMirror: blocks, flat lists, media, a format bar and a slash menu. |
| [`@parasolui/formula`](packages/formula) | A formula language (parse, type-check, evaluate) that runs in a browser, Node or a Worker, and its editor. |
| [`@parasolui/tree`](packages/tree) | One tree of pages, folders, docs and databases: create, move, ordering, trash and restore. |
| [`@parasolui/sources`](packages/sources) | Places on the web an app can search (pictures, films, books, videos), written as plugins. |
| [`@parasolui/uploads`](packages/uploads) | One safe way in for dropped, pasted or picked files: the real type read from the bytes, size and count limits, SVG cleaned with [DOMPurify](https://github.com/cure53/DOMPurify), photo metadata stripped. |
| [`@parasolui/markup`](packages/markup) | Markup mode for an app's dev build: change words in place, try styles and pin notes with screenshots, then send them to a task list or an agent. Its Vite plugin tags each element with the file and line that wrote it. |
| [`@parasolui/checks`](packages/checks) | `parasol-check`: the design rules a script can check, as lints over any repo's Svelte, CSS and TS. No install needed in the repo it checks. |

`apps/catalog` is the documentation and the worked example: an entry for every component, rule,
theme and token, each showing the real thing. Its data views use The Metropolitan Museum of Art's
[open access](https://www.metmuseum.org/policies/image-resources) collection (CC0) and its wiki
uses public-domain books from [Project Gutenberg](https://www.gutenberg.org).

## Develop

Node 24 (see `.nvmrc`).

```bash
npm ci               # exactly what package-lock.json names; install scripts are off (.npmrc)
npm run dev          # the catalog
npm test             # unit tests (Vitest)
npm run check        # svelte-check
npm run check:design # token checks in every theme, and the lints on the code
npm run tokens:build # regenerate packages/tokens/generated from the token JSON
```

The catalog's museum data isn't in the repo. `node apps/catalog/scripts/museum/fetch.mjs`
downloads it; the Collection page says where it goes.

## An app on the kit

Build it in your fork, as a folder in `apps/`. The repo is an npm workspace, so an app that lists
the packages it uses as `"@parasolui/ui": "*"` (and so on) in its `package.json` gets the copies in
`packages/`, with your changes to them. `apps/bench` is a small one to start from. After adding
the app, run `npm install` once to add it to `package-lock.json`, commit the lockfile, and install
with `npm ci` from then on.

```ts
// vite.config.ts
import { parasol } from '@parasolui/ui/vite'
export default defineConfig({ plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts', theme: { key: 'my-app:theme' } })] })
```

```css
/* src/app.css */
@import 'tailwindcss' source('.');
@import '@parasolui/ui/styles/parasol.css';
```

The stylesheet carries Light and Dark; another theme loads when it is chosen, and `theme` puts the saved
one on the page before anything else loads (see [First paint](docs/fast-apps.md#first-paint-the-css-of-one-theme)).

```svelte
<DesktopShell fill="window">
	{#snippet sidebar()}<Sidebar title="My app" bind:mode>…</Sidebar>{/snippet}
	<main>…</main>
	<DockPane id="inspector" side="end">…</DockPane>
	{#snippet overlay()}<CommandPalette bind:open {actions} placeholder="Search commands" />{/snippet}
</DesktopShell>
```

To put it on the web as static files, with its data on a host of its own, see
[Deploy a static app](docs/deploy-static-app.md).

### Browsers

The kit's CSS is built on Tailwind 4 (`color-mix()`, `@property`, cascade layers), so an app on it needs
Chrome or Edge 111, Firefox 128 or Safari 16.4, or later.

When the app sets no `build.target` of its own, the plugin has the build keep class fields, private
members, `?.` and `??=` as written, where Vite's default target turns them into helper code (Svelte compiles
`$state` in a class to a private field). In Parasol Bench that is 58 KB less entry JavaScript (13.5 KB
brotli). That syntax needs Chrome or Edge 91, Firefox 90 or Safari 15, all older than the
browsers above. The CSS is built as Vite builds it.

The plugin also leaves out Vite's module preload polyfill unless the app turns it on. A browser without
`modulepreload` (Firefox before 115, Safari before 17) fetches each module when it is imported, not ahead.

An app that sets `build.target` keeps its own. `'esnext'`, as this repo's apps use, also leaves CSS nesting
as written, which needs Chrome or Edge 120, Firefox 117 or Safari 17.2.

## Design rules

[docs/design-rules.md](docs/design-rules.md) lists the numbered rules, with a page for each in
[docs/rules](docs/rules). `parasol-check` enforces the ones a script can check, in this repo or any
other: see [Checking a repo](docs/checking-a-repo.md).

## Dependencies and supply chain

- Direct dependencies are pinned to exact versions. Install with `npm ci`, which installs exactly
  what `package-lock.json` names; CI does the same.
- Install scripts are off for every package (`ignore-scripts=true`).
- Peer dependencies are ranges. In a fork, the lockfile decides what is installed, and a range
  lets the fork's owner take a security fix in a library by bumping it in the root `package.json`,
  without waiting for a release here.
- Updates arrive as Renovate pull requests no sooner than 7 days after a release, and a person
  merges each one. Nothing merges itself.
- GitHub Actions are pinned by commit SHA, and workflows get read-only tokens.
- CI checks registry signatures (`npm audit signatures`) and known vulnerabilities on every change.
- A release publishes from CI with npm provenance; there is no npm token to leak.

A fork keeps these protections, because `.npmrc` and `renovate.json` come with it: exact pins, no
install scripts, and updates as pull requests at least 7 days after release, merged by a person.
Turn on Renovate for the fork to get those pull requests. Taking dependency updates is then up to
whoever owns the fork.

Found a security problem? Please report it privately: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
