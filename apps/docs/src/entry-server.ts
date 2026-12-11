/** The prerender's side (scripts/prerender.mjs): a page drawn as HTML with svelte/server, for the browser to hydrate. */
import { render } from 'svelte/server'
import App from './App.svelte'
import { pages, nav } from 'virtual:docs'

export const ids = nav.sections.flatMap((s) => s.pages.map((p) => ({ id: p.id, href: p.href })))

export async function renderPage(id: string) {
	const { default: page } = await pages[id]()
	const drawn = render(App, { props: { page } })
	return { page, head: drawn.head, body: drawn.body }
}
