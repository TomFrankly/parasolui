---
title: Work offline
summary: Let an app that keeps its data on the device load with no network, and tell people when a new version is ready.
parts: [offline]
status: ready
---

An app has two halves: its data, and its own files (the HTML, JavaScript, CSS, fonts and icons). Keeping the data in SQLite, IndexedDB or the browser's file system makes the data available offline, but the browser still asks your server for the files each time the app loads. With no network, the page doesn't open at all.

The kit's `offline` setting saves the files too. After one visit, the app loads with no network, including the screens that load later.

## When to turn it on

Turn it on when the app's data is on the device: a notes app, a writing app, a tracker that saves to the browser.

Leave it off for:

- **An app whose data is on a server.** It would open with no network and then have nothing to show. People would also stay on an old version until they reload, while your server moves on.
- **A docs site, a landing page or a blog.** Visitors would download every page to read one, and see yesterday's page after you publish.

The setting is off unless you add it.

## Turn it on

1. Add `offline` to the plugin in `vite.config.ts`:

   ```ts
   parasol({ icons: 'src/app-icons.ts', theme: THEME, offline: true })
   ```

2. Start it when the app mounts, in `App.svelte`:

   ```ts
   import { onMount } from 'svelte'
   import { offline } from '@parasolui/ui/offline'
   import { tasks } from './data'
   import { toaster } from './toaster'

   onMount(() => offline.start({ toaster, beforeReload: () => tasks.flush() }))
   ```

   `beforeReload` saves what isn't saved yet. Here `tasks` is what `persistSource` returned for [an app with its own store](database-app.md): `flush()` sends the last changes and settles once the store has them. With several sources, wait for all of them: `Promise.all([tasks.flush(), notes.flush()])`. If your own code does the saving, return its promise. If the app saves every change at once, leave `beforeReload` out.

`npm run build` then writes `sw.js` beside `index.html` and says how much it saves. It's a service worker, a script the browser runs between the app and the network. If the build has the setting and nothing calls `offline.start()`, the build warns you.

Serve `sw.js` from the same place as `index.html`. The setting works with Vite's `base`, a subfolder included, but not with a base on another host.

## Tell people about a new version

The saved copy is what loads, so a deploy doesn't show up on the next visit by itself. The app looks for a new version when it loads, when someone comes back to its window, and every hour. It saves the new version in the background, then shows "A new version is ready" with **Reload**.

- **Reload** waits for `beforeReload`, then loads the new version. If `beforeReload` throws or rejects, the page stays as it is and the message changes to "Couldn't save your changes" with **Retry**.
- Every **Reload** the kit offers waits for `beforeReload`, such as the one shown when a screen's code is gone after a deploy. For a Reload button of your own, call `reloadPage()` from `@parasolui/ui/lazy`, which does the same.
- Only the tab where someone chooses **Reload** reloads. Other tabs keep their text and keep working on the old version until they reload too, so two tabs can run two versions for a while. A tab on the old version never writes over data saved with a higher `version` (`persistSource`): it says so, and stops saving until it's reloaded. Data you store yourself needs the same check.
- Someone who ignores the message gets the new version after they close every tab of the app.

To show the message your own way, leave `toaster` out, read `offline.updateReady` and call `offline.update()`.

## Offer to install the app

Chrome and Edge can install a site as an app, if it has a web app manifest. `offline.installable` is true while the browser offers it, and `offline.install()` opens the browser's dialog:

```svelte
{#if offline.installable}
	<SidebarItem icon="lucide:download" label="Install App" onclick={() => offline.install()} />
{/if}
```

Safari and Firefox don't let a page ask, so `installable` stays false there. On an iPhone or iPad, people use **Share**, then **Add to Home Screen**. This part also works without the `offline` setting.

## What's saved

The first visit saves every file the build made and every file in `public/`, after the first screen has drawn. That's a bigger download than the first screen alone, usually a few megabytes, and the build prints the total before compression. Each later version downloads only the files that changed.

Files a host reads and doesn't serve (`_headers`, `_redirects`), error pages (`404.html`), source maps and files whose name starts with a dot are never saved.

A version is saved whole or not at all. If one file doesn't load, people keep the version they have, and the browser console says which file it was.

Pass an object in place of `true` to change what's saved:

```ts
offline: {
	skip: ['share/**'],
	saveOnUse: ['dictionaries/**'],
	serverPaths: ['auth/**'],
}
```

| Option        | What it does                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `skip`        | Files not to save, such as share images. They load from the network each time.                                                                                     |
| `saveOnUse`   | Large files to save the first time they're used, not on the first visit. A new version keeps the saved copy unless the file changed.                               |
| `serverPaths` | Addresses your server answers, or another app's under this one. Opening one goes to the network, and anything else opens the app. `api/**` is always the server's. |

Each is a list of paths with no leading slash: `*` matches within a folder and `**` across folders. A regular expression works too.

## What still needs the network

- Requests to an API or another site. The setting doesn't touch them, so your code handles a failed one. `connection.online` from `@parasolui/ui/sync` says whether the browser is online.
- Icons that aren't in `app-icons.ts`, and the icon picker's sources that search Iconify, which come from the Iconify API. [Register every icon the app draws](../start/project-setup.md#icons).
- Pictures and fonts from other sites. Put a copy in `public/`, or save them with the app's data.

Emoji don't need it. The kit has the list for the icon picker and the editor's `:` menu, and the device's own font draws them.

A browser can delete a site's saved files, and its data, when the device runs low on space. Safari also deletes them after seven days of use without a visit to the site, unless the app is on the Home Screen or in the Dock. The files come back on the next visit with a network. The data doesn't, so ask the browser to keep it with `navigator.storage.persist()`, and give people a way to export it. [Data a browser can delete](database-app.md#data-a-browser-can-delete) has both.

## Replace a service worker you already have

If the app has a service worker of its own, people who visited before have it, and the page it saved. Those copies have to find the kit's worker, so swap them in this order:

1. Take out your worker, its build step and the code that registers it. Turn `offline` on as above.
2. Serve the kit's `sw.js` where yours was. The browser then sees a new version of the worker it has, saves the kit's copy and lets it wait. If yours had another name, also copy the built `sw.js` to that name after each build: the old page only looks there.
3. The kit's worker takes over when a page posts `skip-waiting` to it. If your old page did that for its own updates with the same message, its Reload works as before. Otherwise the kit's version loads once every tab of the app is closed.
4. The kit never deletes files it didn't save. Remove your old worker's caches once the kit's worker runs the app, and not while it still waits, since the old one answers from them until then:

   ```ts
   async function clearOldCopy() {
   	if (!('serviceWorker' in navigator)) return
   	const names = await caches.keys()
   	const old = names.filter((name) => name.startsWith('my-app-'))
   	if (!old.length || !names.some((name) => name.startsWith('parasol-offline:'))) return
   	const worker = await navigator.serviceWorker.ready
   	if (worker.installing || worker.waiting) return
   	await Promise.all(old.map((name) => caches.delete(name)))
   }
   ```

   Replace `my-app-` with how your worker's cache names start. Call it when the app mounts, after `offline.start()`. If the kit's worker isn't running yet, it does nothing, and the next visit clears them.

Keep `clearOldCopy` for as long as someone might come back with the old copy. The app's own data, in localStorage or IndexedDB, isn't part of either copy and stays as it is.

## Test it

The dev server never uses the saved copy, so your changes show at once. Test a build:

1. Run `npm run build`, then `npx vite preview`, and open the address it prints. Service workers need `https` or `localhost`, so another device can't use your computer's IP address.
2. In Chrome's DevTools, open **Application**, then **Service workers**, and wait until it says the worker is activated.
3. Tick **Offline** there and reload. Open every screen, the ones you haven't opened yet included.
4. Untick **Offline**, change something, and build again. Leave the app for a minute, come back to it, and choose **Reload** in the message.

The saved copy belongs to the address. If another app of yours previews on the same port, you may see the first one until you reload, so give each app its own preview port.

## Turn it off

Set `offline: false` and deploy. That build's `sw.js` removes the saved files and then itself: people see the update message once more, and from then on the app loads from the network. The app's data isn't touched.

Keep `offline: false` for as long as someone might come back with an old copy. If you delete the setting instead, there's no `sw.js` to remove the copy. An app that was open and calls `offline.start()` notices the missing file and offers **Reload**, but it leaves the saved files in the browser.
