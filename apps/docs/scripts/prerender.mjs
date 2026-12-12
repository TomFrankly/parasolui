/**
 * The build's last step: draws each page the nav lists as HTML (svelte/server, through the SSR build
 * of src/entry-server.ts in dist-ssr), so a page reads without JavaScript and search engines see it.
 * The first page is dist/index.html, every other dist/<id>/index.html; the browser hydrates them
 * (src/main.ts, by `data-page`). dist-ssr is removed after.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const ssr = join(root, 'dist-ssr')
const template = readFileSync(join(dist, 'index.html'), 'utf8')
const { ids, renderPage } = await import(pathToFileURL(join(ssr, 'entry-server.js')).href)

const attr = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

let first = true
for (const { id } of ids) {
	const { head, body } = await renderPage(id)
	const html = template
		.replace('<!--docs-head-->', head)
		.replace(/<title>[^<]*<\/title>\s*/, head.includes('<title>') ? '' : '$&')
		.replace('<div id="app"><!--docs-body--></div>', `<div id="app" data-page="${attr(id)}">${body}</div>`)
	const dir = first ? dist : join(dist, id)
	mkdirSync(dir, { recursive: true })
	writeFileSync(join(dir, 'index.html'), html)
	first = false
}
rmSync(ssr, { recursive: true, force: true })
console.log(`Prerendered ${ids.length} pages into ${dist}`)
