// Builds the site Wrangler deploys, from site.json: the bench under its base path, the landing page
// (apps/site) at the root with the 404 page, robots.txt, the sitemap and llms.txt, the `_headers` file and
// the Wrangler config.
//
//   node apps/bench/deploy/build.mjs            # into apps/bench/deploy/out
//
// Then `npx wrangler deploy --config out/wrangler.json` from this folder (npm run deploy does both).
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HERE, dataUrl, headersFile, llmsFile, mediaUrl, origin, readSite, robotsFile, sitemapFile, wranglerConfig } from './site.mjs'

const APP = resolve(HERE, '..')
/** The landing page, built into the host's root. */
const LANDING = resolve(HERE, '../../site')
/** Workers static assets: at most this many files, each at most this big (the free plan's limits). */
const MAX_FILES = 20_000
const MAX_FILE_BYTES = 25 * 1024 * 1024

/** Runs `vite build` for the app in `dir` (the bench's by default) with `env` set, into `outDir`. */
function buildApp(outDir, env, { dir = APP, empty = true } = {}) {
	const vite = join(dirname(createRequire(join(dir, 'package.json')).resolve('vite/package.json')), 'bin/vite.js')
	return new Promise((done, fail) => {
		const child = spawn(process.execPath, [vite, 'build', '--outDir', outDir, ...(empty ? ['--emptyOutDir'] : []), '--logLevel', 'warn'], { cwd: dir, env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'] })
		child.on('error', fail)
		child.on('exit', (code) => (code === 0 ? done() : fail(new Error(`vite build exited with ${code}`))))
	})
}

const fill = (html, site) => html.replaceAll('{{base}}', site.base).replaceAll('{{repo}}', site.repo ?? `https://${site.host}/`)

/**
 * The root pages into `pub` beside the app's folder: the landing page (apps/site, its links and data
 * address from site.json, see its site.config.mjs) and the 404 page (root/, on the kit's tokens).
 */
async function buildRoot(pub, site, data, media) {
	// The docs site isn't deployed with these pages, so the agent prompt's docs index is this host's llms.txt, which is.
	const env = { SITE_URL: `${origin(site)}/`, SITE_AGENT_DOCS_URL: `${origin(site)}/llms.txt`, SITE_DEMO_URL: site.base, ...(site.repo && { SITE_REPO_URL: site.repo }), ...(data && { SITE_DATA_URL: data }), ...(media && media !== data && { SITE_MEDIA_URL: media }) }
	await buildApp(pub, env, { dir: LANDING, empty: false })
	const root = join(HERE, 'root')
	const { build } = await import('vite')
	await build({
		root,
		base: '/',
		configFile: false,
		logLevel: 'warn',
		build: { outDir: pub, emptyOutDir: false, rollupOptions: { input: { notFound: join(root, '404.html') } } },
	})
	writeFileSync(join(pub, '404.html'), fill(readFileSync(join(pub, '404.html'), 'utf8'), site))
	writeFileSync(join(pub, 'robots.txt'), robotsFile(site))
	writeFileSync(join(pub, 'sitemap.xml'), sitemapFile(site))
	writeFileSync(join(pub, 'llms.txt'), llmsFile(site))
}

function* files(dir) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name)
		if (e.isDirectory()) yield* files(p)
		else yield p
	}
}

/**
 * Builds the site into `outDir` (`public/` and `wrangler.json`). `data` is the address the app
 * fetches its data from: the site's data host unless given; `null` for the `data` folder beside the
 * app (a test serves one there).
 */
export async function buildSite(site, { outDir = join(HERE, 'out'), data = dataUrl(site), media = data ? mediaUrl(site) : null } = {}) {
	const pub = join(outDir, 'public')
	rmSync(outDir, { recursive: true, force: true })
	mkdirSync(pub, { recursive: true })
	const appDir = join(pub, site.base)
	const env = { BENCH_BASE: site.base, BENCH_DATA_URL: data ?? '', ...(media && media !== data && { BENCH_MEDIA_URL: media }) }
	await buildApp(appDir, env)
	// The root pages, unless the app itself is at the root.
	if (site.base !== '/') await buildRoot(pub, site, data, media)
	else cpSync(join(appDir, 'index.html'), join(pub, '404.html'))
	writeFileSync(join(pub, '_headers'), headersFile(site))
	writeFileSync(join(outDir, 'wrangler.json'), `${JSON.stringify(wranglerConfig(site), null, '\t')}\n`)

	const all = [...files(pub)]
	if (all.length > MAX_FILES) throw new Error(`${all.length} files: Workers static assets take at most ${MAX_FILES}`)
	for (const f of all) if (statSync(f).size > MAX_FILE_BYTES) throw new Error(`${relative(pub, f)} is over 25 MiB, the most Workers static assets take per file`)
	return { outDir, files: all.length, bytes: all.reduce((n, f) => n + statSync(f).size, 0) }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const site = readSite()
	const built = await buildSite(site)
	console.log(`Built ${built.files} files (${(built.bytes / 1024 / 1024).toFixed(1)} MiB) into ${relative(process.cwd(), built.outDir) || '.'}: the app at ${site.base}, its data from ${dataUrl(site)}`)
}
