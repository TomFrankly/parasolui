import { hydrate, mount } from 'svelte'
// The stylesheet first, so the first frame is styled.
import './app.css'
import App from './App.svelte'
import { pages, nav, site } from 'virtual:docs'

/** The page this address shows: the first in the nav at the docs' root, else `<base><id>/`. */
function pageId(): string {
	const path = decodeURIComponent(location.pathname)
	const rest = path.startsWith(site.base) ? path.slice(site.base.length).replace(/\/$/, '').replace(/\.html$/, '') : ''
	const all = nav.sections.flatMap((s) => s.pages)
	return all.find((p) => p.id === rest)?.id ?? all[0].id
}

const target = document.getElementById('app')!
const id = target.dataset.page ?? pageId()
const { default: page } = await pages[id]()
// A prerendered page (scripts/prerender.mjs) is taken over where it is; the dev server draws it here.
if (target.dataset.page) hydrate(App, { target, props: { page } })
else mount(App, { target, props: { page } })
