/**
 * The catalog's examples (apps/catalog/src/examples), the live part of a `::example[part:x]`: each
 * loads when a page shows it, as in the catalog, and mounts into its place in the page's HTML.
 */
import { mount, unmount } from 'svelte'
import { examples as loaders } from 'virtual:docs'

/** An example's loader, by its file (`apps/catalog/src/examples/part/button.svelte`): the docs plugin lists those the pages embed. */
export const exampleLoader = (file: string) => loaders[file]

/** Mounts every example in `root`; the returned function unmounts them. */
export function mountExamples(root: HTMLElement, examples: Record<string, { file: string }>): () => void {
	const mounted: Record<string, unknown>[] = []
	let gone = false
	for (const place of root.querySelectorAll<HTMLElement>('[data-example]')) {
		const label = place.dataset.example ?? ''
		const target = place.querySelector<HTMLElement>('[data-example-live]')
		const load = examples[label] && exampleLoader(examples[label].file)
		if (!target || !load) continue
		load().then(
			(mod) => {
				if (gone) return
				target.replaceChildren()
				mounted.push(mount(mod.default, { target }))
			},
			(error) => {
				target.textContent = `This example didn't load: ${error instanceof Error ? error.message : String(error)}`
			},
		)
	}
	return () => {
		gone = true
		for (const m of mounted) void unmount(m)
	}
}
