/**
 * Moving between the site's pages without a reload, as a single-page app does, while every page
 * keeps its own address and its own prerendered HTML (so search engines and a link opened in a
 * new tab get the real page). A click on a link to another of the site's pages draws that page in
 * place and pushes its address; Back and Forward draw the page they land on and put the scroll
 * back. Whatever doesn't change (the header, the nav and its scroll) stays as it was, with no flash.
 *
 * A history entry within one page (a menu that Back closes, an anchor) stays the browser's too.
 * Links it leaves to the browser: another site, a new tab or window (a modifier key, `target`),
 * a download, a link to a spot on the same page, and any address `resolve` doesn't know.
 *
 * Written for any site, so it can move into the kit's site parts with the rest of them.
 */

export type SiteRouter = {
	/** The page an address shows, or null for one the router should leave to the browser. */
	resolve: (url: URL) => string | null
	/** Draw the page (`id`) for this address. False leaves it to the browser instead. */
	show: (id: string, url: URL) => Promise<boolean>
	/** The area that scrolls: its scroll is kept for Back and Forward. Default: the window. */
	scroller?: () => HTMLElement | null
	/** Rewrites the address a click goes to before it's drawn and pushed, to carry a setting the whole site keeps in the address (the docs' `?for=agent`). */
	carry?: (url: URL) => URL
}

type Saved = { siteScroll?: number }

export function siteRouter({ resolve, show, scroller, carry = (url) => url }: SiteRouter): () => void {
	const area = () => scroller?.() ?? null
	const readScroll = () => area()?.scrollTop ?? scrollY
	const scrollTop = (top: number) => {
		const el = area()
		if (el) el.scrollTop = top
		else window.scrollTo(0, top)
	}
	/** After a page is drawn: its anchor if the address has one, else `top`. */
	const land = (url: URL, top: number) => {
		const target = url.hash ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null
		if (target) target.scrollIntoView()
		else scrollTop(top)
	}
	/**
	 * The page that's drawn, to tell a new page from a menu's or an anchor's history entry. Its path
	 * only: a page rewrites its own query (`?for=agent`) in place, and that is still the same page.
	 */
	const here = () => location.pathname
	let drawn = here()
	const remember = () => history.replaceState({ ...(history.state as object), siteScroll: readScroll() } satisfies Saved, '')

	async function onclick(e: MouseEvent): Promise<void> {
		if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
		const a = (e.target as Element | null)?.closest?.('a')
		if (!a || !a.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
		const url = carry(new URL(a.href))
		if (url.origin !== location.origin) return
		if (url.pathname === location.pathname && url.search === location.search) return
		const id = resolve(url)
		if (id == null) return
		e.preventDefault()
		remember()
		if (!(await show(id, url))) {
			// link-ok: a same-origin address the click already led to, checked above
			location.href = url.href
			return
		}
		history.pushState({ siteScroll: 0 } satisfies Saved, '', url)
		drawn = here()
		land(url, 0)
	}
	async function onpop(): Promise<void> {
		// The same page (a menu closing, an anchor): the browser and the menu handle it.
		if (here() === drawn) return
		drawn = here()
		const url = new URL(location.href)
		const id = resolve(url)
		if (id == null || !(await show(id, url))) {
			location.reload()
			return
		}
		land(url, (history.state as Saved | null)?.siteScroll ?? 0)
	}

	// The browser's own scroll restore would act before the page is drawn.
	const restore = history.scrollRestoration
	history.scrollRestoration = 'manual'
	document.addEventListener('click', onclick)
	addEventListener('popstate', onpop)
	return () => {
		history.scrollRestoration = restore
		document.removeEventListener('click', onclick)
		removeEventListener('popstate', onpop)
	}
}
