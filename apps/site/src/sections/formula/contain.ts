import { mount, unmount, type Component } from 'svelte'
import type { Attachment } from 'svelte/attachments'

/**
 * Mounts `App` as its own Svelte root inside the element, and keeps the keys typed in it there:
 * the page and the demos around it never see them. Its own root, because Svelte handles most
 * events at the root it was mounted into: stopped any lower, the cell's own handlers would miss
 * them too. Popups the cell opens are portaled to <body>, outside this element.
 */
export const contained =
	(App: Component): Attachment<HTMLElement> =>
	(element) => {
		const host = document.createElement('div')
		host.style.cssText = 'width:100%;height:100%'
		element.append(host)
		const app = mount(App, { target: host })
		const stop = (e: Event) => e.stopPropagation()
		const keys = ['keydown', 'keyup', 'keypress'] as const
		for (const k of keys) element.addEventListener(k, stop)
		return () => {
			for (const k of keys) element.removeEventListener(k, stop)
			void unmount(app)
			host.remove()
		}
	}
