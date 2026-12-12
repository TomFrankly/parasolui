/** Which demo the hero shows, shared by the frame and the switcher under it, and each demo's code once it has loaded. */
import type { Component } from 'svelte'
import type { ThemeChoice } from '@parasolui/ui/theme'
import { DEMOS } from './demos/registry'
// The site's one theme state (the Notes demo's picker uses it too). Making it puts the saved theme
// on <html>, so the page and every demo come up in it.
import { theme } from './demos/notes/theme.svelte'

class Stage {
	current = $state(DEMOS[0]?.id ?? '')
	loaded = $state.raw<Record<string, Component>>({})

	get demo() {
		return DEMOS.find((d) => d.id === this.current)
	}
	get app() {
		return this.loaded[this.current]
	}
	/** Shows a demo, loading its code the first time. */
	async show(id: string) {
		const d = DEMOS.find((x) => x.id === id)
		if (!d) return
		this.current = id
		if (!this.loaded[id]) this.loaded = { ...this.loaded, [id]: await d.load() }
	}
	/** Switches the whole site to a kit theme (or 'system'): the landing page and every demo, remembered. */
	setTheme(id: ThemeChoice) {
		theme.set(id)
	}
	/** The theme on screen (System resolved to Light or Dark). */
	get shownTheme() {
		return theme.shown
	}
}

export const stage = new Stage()
