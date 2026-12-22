---
title: Secure your app
summary: What the kit checks for you, and what your app and its server have to do themselves.
status: draft
---

The kit is the interface. It has no server, no sign-in and no database, so the rules about who may do what are yours to write. This page lists them.

## On your server

- **Check every request.** Hiding a button or leaving a command out of ⌘K doesn't stop anyone from sending the request it would have sent. Check who is asking, and whether they may, each time.
- **Keep keys off the page.** Everything in the app's build is public, including any variable whose name starts with `VITE_`. Call an API that needs a secret key from your server.
- **Check what's saved.** The kit's fields check what people type to help them. Anyone can send your server something else, so check it again there.
- **Pass values to SQL as parameters.** Never put them in the text of the query.
- **Check files again.** The kit checks and cleans a file in the browser, and takes the place out of photos and videos unless you [keep it](rich-text-page.md#keep-where-a-photo-was-taken). A server that takes files checks their type and size itself, and sends them back with the headers from the package's `headersFor`. A separate domain for people's files is safer still.
- **Run your own picture proxy, if you want one.** The kit includes none. A picture linked from another site loads from that site, which learns the reader's IP address. [Load linked pictures through your server](rich-text-page.md#load-linked-pictures-through-your-server) shows how to point the page editor at yours, and what the proxy has to refuse.
- **Mark formulas in files you export.** Text that starts with `=`, `+`, `-` or `@` runs as a formula when a spreadsheet opens the file. The kit's [CSV export](database-app.md#export-as-csv) marks it as text. In an export of your own, pass each text through `csvText` from `@parasolui/views/core`.
- **Refuse requests from other sites.** With cookies for sign-in, set `SameSite`, `Secure` and `HttpOnly`, and check the `Origin` of every request that changes something.

## In the app

- Text from people or an API is safe in `{text}`. With `{@html …}` it runs as code, so clean it first.
- Don't keep sign-in tokens in `localStorage`. Any script on the page can read them.
- Remember what's saved in the browser when someone signs out on a shared computer: clear it, or say it stays.

## Headers

Your host sends these, and the kit can't set them for you:

| Header                                             | What it does                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| `Content-Security-Policy`                          | Limits what the page may load and run, so a script that gets in can do less |
| `Content-Security-Policy: frame-ancestors 'none'`  | Stops another site from showing your app in a frame and stealing clicks     |
| `Strict-Transport-Security`                        | Keeps browsers on https                                                     |
| `X-Content-Type-Options: nosniff`                  | Stops browsers from guessing a file's type                                  |
| `Referrer-Policy: strict-origin-when-cross-origin` | Keeps your pages' addresses from other sites                                |

The kit writes one inline script, the one that sets the saved theme before the page draws. Allow it by its hash, which `themeBootHash` from `@parasolui/ui/vite` returns for your theme options. Icons that aren't in your app's icon module come from Iconify's servers, so register the ones you use or allow those servers in `connect-src`.

## While you develop

- **Keep the dev server on this computer.** Vite answers only this computer unless you set `server.host` or pass `--host`. With either one, everyone on the network can read your source. Leave `server.allowedHosts` as a list of names, never `true`.
- **Guard your own endpoints.** A Vite plugin's middleware runs before Vite checks which name a request came in under. Wrap it in `guarded` from `@parasolui/ui/dev-guard`, as the kit's own plugins do, and pass `ownPages: true` when only your app should call it.
- **Read what markup mode sends.** Its notes to a coding agent quote words from the page. When those come from other people's data, read the note before an agent acts on it.
- **Keep install scripts off.** The starter's `.npmrc` stops packages from running code when they're installed.

## When the kit has a fix

Your app holds its own copy of the kit, so a security fix reaches it when you take it: pull the kit's clone, then run `npm run kit:sync -- ../parasolui`. The repo's security advisories say when there is one.
