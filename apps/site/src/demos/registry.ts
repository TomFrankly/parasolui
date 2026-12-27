/**
 * The demo apps the landing page's hero switches between. Each is a folder here with an
 * `App.svelte` that fills the box it's given (a flex child: `flex min-h-0 min-w-0 flex-1`), built
 * on the kit with data it ships itself. A demo's code loads when it is first shown.
 */
import type { Component } from 'svelte'

export type Demo = { id: string; name: string; icon: string; load: () => Promise<Component> }

const apps = import.meta.glob<{ default: Component }>('./*/App.svelte')
const demo = (id: string, name: string, icon: string): Demo => ({
	id,
	name,
	icon,
	load: async () => (await apps[`./${id}/App.svelte`]()).default,
})

export const DEMOS: Demo[] = [demo('data', 'Database', 'table'), demo('notes', 'Notes', 'notebook-pen'), demo('helpdesk', 'Help desk', 'inbox'), demo('chat', 'Chat', 'message-square'), demo('tasks', 'Tasks', 'list-checks')].filter((d) => `./${d.id}/App.svelte` in apps)
