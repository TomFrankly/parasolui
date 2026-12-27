// The deploy's one config, site.json, and everything made from it: the app's and the data's
// addresses, the Wrangler config, the cache headers and the data host's CORS rules. Nothing else in
// the deploy names a host or a path.
import { readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = dirname(fileURLToPath(import.meta.url))

/** Hashed build files and a frozen dataset's files never change at their address. */
export const IMMUTABLE = 'public, max-age=31536000, immutable'
/** index.html and a dataset's manifest and index: the browser asks each time whether they changed. */
export const REVALIDATE = 'no-cache'
/** The data files a browser always revalidates: what names every other file. */
export const ENTRY_FILES = ['manifest.json', 'index.json']

/** worker/missing.mjs, which imports nothing, has these two as well. */
export const CSP = "frame-ancestors 'self'"
/**
 * Browsers use only https for this host for a day after each visit. A short time while it's new,
 * since it can't be taken back early; this host alone (no includeSubDomains, no preload).
 */
export const HSTS = 'max-age=86400'

/** The Workers runtime version the site is deployed against. */
const COMPATIBILITY_DATE = '2026-11-24'

const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/
const DATASET = /^[a-z0-9][a-z0-9.-]{0,62}$/

/** site.json (or `file`), checked. */
export function readSite(file = join(HERE, 'site.json')) {
	return checkSite(JSON.parse(readFileSync(file, 'utf8')))
}

/** Throws on the first field that's wrong, naming it; returns the site with its base path ending in `/`. */
export function checkSite(site) {
	const bad = (field, want) => {
		throw new Error(`site.json: ${field} must be ${want}`)
	}
	if (!NAME.test(site?.worker ?? '')) bad('worker', 'a Worker name (lowercase letters, digits and -)')
	if (!HOST.test(site.host ?? '')) bad('host', 'a host name, like example.com (no https://, no path)')
	if (typeof site.base !== 'string' || !site.base.startsWith('/') || /[?#\\]|\/\.{1,2}(\/|$)|\/\//.test(site.base)) bad('base', 'a path starting with /, like /demo/ or /')
	if (site.search != null && typeof site.search !== 'boolean') bad('search', 'true or false (false keeps the whole host out of search)')
	if (site.repo != null && !/^https:\/\/\S+$/.test(site.repo)) bad('repo', 'an https:// address')
	if (!NAME.test(site.data?.bucket ?? '') || site.data.bucket.length < 3) bad('data.bucket', 'an R2 bucket name')
	if (!HOST.test(site.data.host ?? '')) bad('data.host', 'a host name for the bucket')
	if (site.data.host === site.host) bad('data.host', 'a host of its own, not the app’s')
	if (!DATASET.test(site.data.dataset ?? '')) bad('data.dataset', 'a folder name for the dataset version, like bench-v3')
	return { ...site, base: site.base.endsWith('/') ? site.base : `${site.base}/` }
}

export const origin = (site) => `https://${site.host}`
export const appUrl = (site) => `https://${site.host}${site.base}`
/** The dataset version's folder on the data host: the app's BENCH_DATA_URL. */
export const dataUrl = (site) => `https://${site.data.host}/${site.data.dataset}`
/**
 * Where the version's `media/…` files are: an earlier version's folder when site.json's data.media
 * names one (a new version whose pictures and texts are already uploaded reuses them), else its own.
 */
export const mediaUrl = (site) => `https://${site.data.host}/${site.data.media ?? site.data.dataset}`

/** The one script the Worker has, for addresses no file matches. In the checkout, never among the built files. */
export const WORKER = join(HERE, 'worker/missing.mjs')

/**
 * The Worker, on the site's host: static assets, and a script for addresses that have none. `outDir`
 * is the folder the config is written to. The account comes from CLOUDFLARE_ACCOUNT_ID or the login,
 * never from here.
 */
export function wranglerConfig(site, outDir = join(HERE, 'out')) {
	return {
		name: site.worker,
		main: relative(outDir, WORKER).replaceAll('\\', '/'),
		// Upload that file as it is, and no other: nothing is bundled into it or picked up beside it.
		no_bundle: true,
		find_additional_modules: false,
		compatibility_date: COMPATIBILITY_DATE,
		assets: {
			directory: './public',
			// What the script reads the 404 page through.
			binding: 'ASSETS',
			// /demo is sent to /demo/, and /demo/index.html to /demo/.
			html_handling: 'auto-trailing-slash',
			// Any other address goes to the script. With '404-page', Cloudflare would answer someone opening
			// the address itself, without the script and with the headers of `_headers`.
			not_found_handling: 'none',
		},
		routes: [{ pattern: site.host, custom_domain: true }],
		workers_dev: false,
		preview_urls: false,
	}
}

/** The folders of files Vite names by their content's hash: the app's and, when it isn't at the root, the root pages'. */
export const hashedFolders = (site) => [...new Set([`${site.base}assets/`, '/assets/'])]

/**
 * The `_headers` file, for the files the site has; worker/missing.mjs answers every other address.
 * Vite names every file under assets/ by its content's hash, so a new build never reuses an address:
 * those are cached for a year. The pages themselves revalidate, so a deploy shows on the next visit.
 * Each path gets one Cache-Control (two would be joined).
 */
export function headersFile(site) {
	// Only the folder addresses: auto-trailing-slash answers `/index.html`, `/404.html` and the like
	// with a redirect, so a rule for them would never apply.
	const pages = [...new Set(['/', site.base])]
	return [
		'# Made by apps/bench/deploy/build.mjs from site.json.',
		...hashedFolders(site).flatMap((p) => [`${p}*`, `  Cache-Control: ${IMMUTABLE}`]),
		...pages.flatMap((p) => [p, `  Cache-Control: ${REVALIDATE}`]),
		// The demo is an app full of sample data (museum records, public-domain books): kept out of
		// search, so the landing page is what a search finds.
		...(site.base !== '/' && site.search !== false ? [`${site.base}*`, '  X-Robots-Tag: noindex'] : []),
		// So are the landing page's demos on a page of their own (demos.html, answered at /demos).
		...(site.base !== '/' && site.search !== false ? ['/demos', '  X-Robots-Tag: noindex'] : []),
		'/*',
		// site.json's `search: false`: the whole host stays out of search, for a site that isn't ready
		// to be found. robots.txt still lets crawlers in, or they would never read this.
		...(site.search === false ? ['  X-Robots-Tag: noindex'] : []),
		// Another site can't put a page here in a frame. (Not a whole policy: scripts and styles load as before.)
		`  Content-Security-Policy: ${CSP}`,
		`  Strict-Transport-Security: ${HSTS}`,
		'  X-Content-Type-Options: nosniff',
		'  Referrer-Policy: strict-origin-when-cross-origin',
		'',
	].join('\n')
}

/**
 * robots.txt for the app's host: crawl everything (the demo answers with noindex, see headersFile)
 * and find the pages in the sitemap.
 */
export const robotsFile = (site) => `User-agent: *\nAllow: /\n\nSitemap: ${origin(site)}/sitemap.xml\n`

/** The docs llms.txt points agents at, by path in the repo, with what each is for. */
const LLMS_DOCS = [
	['README.md', 'What the kit is and its packages'],
	['docs/start/build-with-an-agent.md', 'Build an app on the kit with a coding agent'],
	['docs/start/quick-start.md', 'Start an app on the kit: copy the starter and the packages'],
	['docs/start/project-setup.md', 'What each file of an app does, tests, taking a newer kit and sending fixes back'],
	['packages/ui/COMPONENTS.md', 'Every component and what it is for'],
	['packages/ui/RECIPES.md', 'Whole screens put together from the kit'],
	['docs/design-rules.md', 'The design rules the kit follows and its linter checks'],
	['docs/fast-apps.md', 'Keeping an app fast'],
	['docs/deploy-static-app.md', 'Deploying an app as static files on Cloudflare'],
]

/** llms.txt (llmstxt.org): what the site is and where its docs are, for agents. The docs are the repo's Markdown. */
export function llmsFile(site) {
	const repo = site.repo ?? `${origin(site)}/`
	const doc = (path) => (site.repo ? `${repo}/blob/main/${path}` : repo)
	return [
		'# Parasol UI',
		'',
		'> An open-source kit for desktop-style web apps on Svelte 5: design tokens and themes, components on Bits UI and shadcn-svelte, a desktop shell, data views (table, board, gallery, list, calendar), a block editor, a formula language and a command palette.',
		'',
		`- Repo: ${repo}`,
		`- Live demo (an app built on the kit): ${appUrl(site)}`,
		'',
		'## Docs',
		'',
		...LLMS_DOCS.map(([path, what]) => `- [${path}](${doc(path)}): ${what}`),
		'',
	].join('\n')
}

/** The sitemap: the landing page only. The demo is an app of sample data, kept out of search. */
export const sitemapFile = (site) =>
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${site.search === false ? '' : `\t<url><loc>${origin(site)}/</loc></url>\n`}</urlset>\n`

/** The bucket's CORS rules (the R2 API's shape): the app's origin may fetch and range-read, nothing else. */
export function corsRules(site) {
	return {
		rules: [
			{
				allowed: { origins: [origin(site)], methods: ['GET', 'HEAD'], headers: ['Range'] },
				exposeHeaders: ['Content-Length', 'Content-Range', 'ETag'],
				maxAgeSeconds: 86400,
			},
		],
	}
}

/** The Cache-Control a dataset file is stored with. */
export const dataCacheControl = (path) => (ENTRY_FILES.includes(path) ? REVALIDATE : IMMUTABLE)

const TYPES = {
	'.json': 'application/json',
	'.ndjson': 'application/x-ndjson',
	'.webp': 'image/webp',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.png': 'image/png',
	'.mp4': 'video/mp4',
	'.webm': 'video/webm',
	'.vtt': 'text/vtt; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
}
export const contentType = (path) => TYPES[path.slice(path.lastIndexOf('.')).toLowerCase()] ?? 'application/octet-stream'

/** Wrangler's output with anything that looks like an account or zone id taken out, for logs. */
export const redact = (text) => String(text).replace(/\b[0-9a-f]{32}\b/gi, '<id>')
