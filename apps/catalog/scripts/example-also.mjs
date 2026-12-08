/**
 * `virtual:example-also`: the entries an example file also stands for (its `export const also`),
 * read from the files' source, so src/examples/index.ts can load each example only when it's
 * shown and still know every entry that has one. `{ 'part:actionregistry': './part/commandpalette.svelte' }`.
 */
import { resolve } from 'node:path'
import { exampleFiles } from './examples.mjs'

const ID = 'virtual:example-also'

export function exampleAlsoPlugin(repo) {
	const dir = resolve(repo, 'apps/catalog/src/examples')
	return {
		name: 'parasol-catalog-example-also',
		resolveId: (id) => (id === ID ? `\0${ID}` : null),
		load(id) {
			if (id !== `\0${ID}`) return null
			const out = {}
			for (const [entry, file] of exampleFiles(repo)) {
				const own = `./${file.slice('apps/catalog/src/examples/'.length)}`
				this.addWatchFile(resolve(repo, file))
				if (own !== `./${entry.replace(':', '/')}.svelte`) out[entry] = own
			}
			this.addWatchFile(dir)
			return `export default ${JSON.stringify(out)}`
		},
	}
}
