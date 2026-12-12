/**
 * A phone's menu (index.html's `#site-menu`): the header's Menu button opens it over the whole
 * screen, as a modal <dialog>, so the page behind is inert and Escape closes it. Like the page's
 * full-screen demos it adds a history entry, so the phone's Back gesture closes it rather than
 * leaving the page. A link in it closes it (a link to a section scrolls there once it's shut), and
 * so does a window that grows past a phone's width.
 */
const menu = document.querySelector<HTMLDialogElement>('#site-menu')
const button = document.querySelector<HTMLButtonElement>('.lp-menu-btn')
const wide = matchMedia('(min-width: 721px)')

/** Whether this opened a history entry that closing should use up. */
let entry = false

function open() {
	if (!menu || menu.open) return
	menu.showModal()
	button?.setAttribute('aria-expanded', 'true')
	history.pushState(history.state, '')
	entry = true
}

/** Closes it; `then` runs once the history entry is gone (a section link scrolls then, not before). */
function close(then?: () => void) {
	if (!menu?.open) return then?.()
	menu.close()
	button?.setAttribute('aria-expanded', 'false')
	if (!entry) return then?.()
	entry = false
	// After the browser has put back the scroll position it keeps with the entry, or that undoes the scroll.
	if (then) addEventListener('popstate', () => requestAnimationFrame(() => requestAnimationFrame(then)), { once: true })
	history.back()
}

if (menu && button) {
	button.addEventListener('click', open)
	menu.querySelector('.lp-menu-close')?.addEventListener('click', () => close())
	// Escape: the dialog closes itself; the history entry goes too.
	menu.addEventListener('cancel', (event) => {
		event.preventDefault()
		close()
	})
	menu.addEventListener('close', () => button.focus({ preventScroll: true }))
	menu.addEventListener('click', (event) => {
		const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
		if (!link) return
		const hash = link.getAttribute('href')!.startsWith('#') ? link.hash : ''
		if (!hash) return close()
		event.preventDefault()
		close(() => document.querySelector(hash)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }))
	})
	addEventListener('popstate', () => {
		if (!entry) return
		entry = false
		menu.close()
		button.setAttribute('aria-expanded', 'false')
	})
	wide.addEventListener('change', () => wide.matches && close())
}
