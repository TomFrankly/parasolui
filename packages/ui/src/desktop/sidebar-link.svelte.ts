/**
 * How a hidden Sidebar's button gets into the main area: DesktopShell keeps one of these, the
 * Sidebar says what it is doing, and SidebarToggle (in the main area's header) shows while it is
 * hidden and opens it again. `from` is where the sidebar's own button was as it hid, so the
 * header's button slides over from there.
 */
import { getContext, setContext } from 'svelte'
import type { SidebarMode } from './sidebar'

const KEY = Symbol('parasol-shell-sidebar')

export class SidebarLink {
	mode = $state<SidebarMode>('open')
	/** Opens the sidebar again; `focus` puts the keyboard on its button. */
	show: (focus: boolean) => void = () => {}
	/** Where the sidebar's button was as the sidebar hid, and whether it had the keyboard. */
	from: { rect: DOMRect; focused: boolean } | null = null
	/** Hidden, it flies out over the page while the pointer is on the window's start edge or the header's button. */
	flyout = $state(false)
	/** Shows the hidden sidebar over the page (true) or lets it go again after a beat (false). */
	peek: (on: boolean) => void = () => {}
	/** The sidebar's shortcut (`Mod+\\`), for the header button's tooltip. */
	keys = $state<string[]>([])
}

export function provideSidebarLink(): SidebarLink {
	const link = new SidebarLink()
	setContext(KEY, link)
	return link
}

/** The shell's link, or undefined outside a DesktopShell. */
export const sidebarLink = (): SidebarLink | undefined => getContext<SidebarLink | undefined>(KEY)
