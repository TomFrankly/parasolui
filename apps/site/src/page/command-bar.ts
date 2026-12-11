/**
 * The site's command bar, loaded on first use: nothing of it is on the first paint's path. main.ts
 * listens for ⌘K (Ctrl+K off a Mac) and imports this; the Command bar section's button calls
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

/** Opens the command bar (on an action's page, if `page` names one). */
export async function openCommandBar(page?: string): Promise<void> {
	;(await load()).show(page)
}

/** ⌘K: opens the command bar, or closes it if it's open. */
export async function toggleCommandBar(): Promise<void> {
	;(await load()).toggle()
}
