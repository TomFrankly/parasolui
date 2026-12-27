/**
 * parasol-check's results for this repo, for the catalog: the module `virtual:code-checks` holds
 * them as they were when the dev server started (or the build ran), and in dev
 * GET /__catalog/code-checks runs the lints again, so the Checks entries follow the code.
 */
import { check } from '@parasolui/checks'
import { guarded } from '@parasolui/ui/dev-guard'

/** Per lint: the findings that fail a run, and the ones the baseline holds. */
export function snapshot(repo) {
	const r = check(repo, { contrast: false })
	const failing = new Set([...r.errors, ...r.warnings])
	const byLint = {}
	for (const f of r.all) {
		const lint = (byLint[f.lint] ??= { failing: [], baselined: [] })
		lint[failing.has(f) ? 'failing' : 'baselined'].push({ file: f.file, line: f.line, what: f.what })
	}
	return { files: r.files, kit: r.kit, baseline: r.baseline, byLint }
}

const ID = 'virtual:code-checks'

export function codeChecksPlugin(repo) {
	return {
		name: 'catalog-code-checks',
		resolveId: (id) => (id === ID ? `\0${ID}` : null),
		load: (id) => (id === `\0${ID}` ? `export default ${JSON.stringify(snapshot(repo))}` : null),
		configureServer(server) {
			const answer = (_req, res) => {
				res.setHeader('content-type', 'application/json')
				try {
					res.end(JSON.stringify(snapshot(repo)))
				} catch (e) {
					res.statusCode = 500
					res.end(JSON.stringify({ error: e.message }))
				}
			}
			// A run takes seconds and holds the server, so only the catalog's own pages can start one.
			server.middlewares.use('/__catalog/code-checks', guarded(server, answer, { ownPages: true }))
		},
	}
}
