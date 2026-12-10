/** Which demo the hero shows, shared by the frame and the switcher under it, and each demo's code once it has loaded. */
import type { Component } from 'svelte'
import { DEMOS } from './demos/registry'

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
}

export const stage = new Stage()
