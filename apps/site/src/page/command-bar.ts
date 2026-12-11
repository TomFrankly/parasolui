/**
 * The site's command bar, kept off the first paint's path: main.ts loads and mounts it (closed) once
 * the page is idle, so the first ⌘K opens it with no wait, or on the first press if that comes
 * sooner. main.ts listens for ⌘K (Ctrl+K off a Mac); the Command bar section's button calls
 * `openCommandBar`. The first call loads the kit's palette and the site's actions and mounts
 * CommandBar.svelte at the end of the page, once.
 */
type Bar = { show: (page?: string) => void; toggle: () => void }

let bar: Promise<Bar> | undefined
function load(): Promise<Bar> {
	bar ??= (async () => {
		const [{ mount }, { default: CommandBar }] = await Promise.all([import('svelte'), import('./CommandBar.svelte'), import('../kit.css')])
		const host = document.createElement('div')
		document.body.append(host)
		return mount(CommandBar, { target: host }) as Bar
	})()
	return bar
}

/** Loads and mounts the bar, closed, ahead of its first use. */
export function warmCommandBar(): void {
	void load()
}

/** Opens the command bar (on an action's page, if `page` names one). */
export async function openCommandBar(page?: string): Promise<void> {
	;(await load()).show(page)
}

/** ⌘K: opens the command bar, or closes it if it's open. */
export async function toggleCommandBar(): Promise<void> {
	;(await load()).toggle()
}
