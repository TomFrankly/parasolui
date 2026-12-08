/**
 * The examples: for every entry that has one, the real thing on its page, to look at and try.
 *
 * - A part, a rule or a flourish gets a file here, named for its entry: `rule/23.svelte` is
 *   `rule:23`, `part/button.svelte` is `part:button`. A file can stand for more entries with
 *   `export const also = ['part:actionregistry']` in a `<script module>`.
 * - A rule's example shows the rule being kept and, where it helps, being broken (Compare, in
 *   ../example). Markup a lint would flag goes in a `*.dont.svelte` beside it, which parasol-check
 *   doesn't read.
 * - A token, a theme and a check are shown by their kind's own page (a specimen, a preview in
 *   that theme, flagged and passing code), so they need no file.
 *
 * Each example loads when it's first shown (its own chunk in a build), not with the window: there
 * are hundreds, and together they pull in most of the kit. `also` is read from the files' source by
 * the dev server and the build (scripts/example-also.mjs), so which entries have one is known
 * before any loads.
 *
 * `npm run catalog -- examples` lists what has none yet.
 * The dev server finds a new file here only when it starts: restart it (`devhub restart
 * parasol-catalog`) after adding one.
 */
import type { Component } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import also from 'virtual:example-also'
import type { Entry } from '../catalog'

type Mod = { default: Component; also?: string[] }
const files = import.meta.glob<Mod>(['./*/*.svelte', '!./*/*.dont.svelte'])

/** Entry id → its example file's loader. */
const loaders = new Map<string, () => Promise<Mod>>()
for (const [path, load] of Object.entries(files)) {
	const m = /^\.\/([\w-]+)\/(.+)\.svelte$/.exec(path)
	if (m) loaders.set(`${m[1]}:${m[2]}`, load)
}
for (const [id, path] of Object.entries(also)) {
	const load = files[path]
	if (load) loaders.set(id, load)
}

/** The examples loaded so far, by entry id. Reactive: a page reading one draws it once it's here. */
const loaded = new SvelteMap<string, Component>()
const loading = new Map<string, Promise<Component | undefined>>()

/** Whether an entry has an example file of its own. */
export const hasExampleFile = (id: string) => loaders.has(id)

/** Loads an entry's example (once); undefined for an entry without one. */
export function loadExample(id: string): Promise<Component | undefined> {
	const have = loaded.get(id)
	if (have) return Promise.resolve(have)
	let p = loading.get(id)
	if (!p) {
		const load = loaders.get(id)
		p = load
			? load().then(
					(mod) => (loaded.set(id, mod.default), mod.default),
					(error): undefined => {
						loading.delete(id)
						console.error(`The example for ${id} didn't load`, error)
						return undefined
					},
				)
			: Promise.resolve(undefined)
		loading.set(id, p)
	}
	return p
}

/** An entry's example once it's loaded, else undefined, and asking starts the load. Reactive. */
export function exampleOf(id: string): Component | undefined {
	const have = loaded.get(id)
	if (!have && loaders.has(id)) void loadExample(id)
	return have
}

/** Kinds whose page draws the example itself. */
const BUILT_IN = new Set<Entry['kind']>(['token', 'theme', 'check'])
export const hasExample = (e: Entry) => BUILT_IN.has(e.kind) || loaders.has(e.id)
