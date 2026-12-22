// BENCH_DATA_URL is an address the app fetches from, or a folder the dev server serves at /data.
// BENCH_MEDIA_URL, when set, is the address its pictures and texts (`media/…`) come from instead: a
// version that reuses an earlier one's media (site.json's data.media).
// BENCH_BASE is the path the app is served under (`/demo/`); unset, the build works from any folder.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { guarded } from '@parasolui/ui/dev-guard'

const DEFAULT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../data')
/** The most problems the dev server lists; past that the folder is plainly not the data. */
const MAX_PROBLEMS = 20

const TYPES = {
	'.json': 'application/json',
	'.ndjson': 'application/x-ndjson',
	'.webp': 'image/webp',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.png': 'image/png',
	'.mp4': 'video/mp4',
	'.webm': 'video/webm',
	'.vtt': 'text/vtt',
	'.txt': 'text/plain; charset=utf-8',
}

export function benchData(env = process.env) {
	const given = env.BENCH_DATA_URL?.trim()
	if (given && /^https?:\/\//i.test(given)) return { url: given.replace(/\/$/, '') }
	// A relative folder is from where npm was run (INIT_CWD), not the app's folder npm runs Vite in.
	const dir = given ? resolve(env.INIT_CWD ?? process.cwd(), given.replace(/^~(?=$|\/)/, homedir())) : DEFAULT_DIR
	return { dir }
}

/**
 * The path the app is served under: `./` (unset) makes a build that works from any folder, a path
 * (`/demo/`) one that works at any address under it. Always ends in `/`.
 */
export function benchBase(env = process.env) {
	const given = env.BENCH_BASE?.trim()
	if (!given || given === '.' || given === './') return './'
	if (!given.startsWith('/') || /[?#\\]|\/\.{1,2}(\/|$)/.test(given)) throw new Error(`BENCH_BASE must be a path starting with /, like /demo/ (got ${given})`)
	return given.endsWith('/') ? given : `${given}/`
}

/** Where the app fetches its data: BENCH_DATA_URL's address, else the folder served at `data` beside the app. */
export function dataAddress(env = process.env) {
	const where = benchData(env)
	const base = benchBase(env)
	return where.url ?? `${base}data`
}

/** Where the app fetches the data's media: BENCH_MEDIA_URL's address, else the data's own. */
export function mediaAddress(env = process.env, data = dataAddress(env)) {
	const given = env.BENCH_MEDIA_URL?.trim()
	if (!given) return data
	if (!/^https?:\/\//i.test(given)) throw new Error(`BENCH_MEDIA_URL must be an https:// address (got ${given})`)
	return given.replace(/\/$/, '')
}

export function checkFolder(dir) {
	const at = join(dir, 'manifest.json')
	if (!existsSync(at)) return [`no manifest.json in ${dir}`]
	let m
	try {
		m = JSON.parse(readFileSync(at, 'utf8'))
	} catch (e) {
		return [`manifest.json: ${e.message}`]
	}
	const out = []
	if (!existsSync(join(dir, 'index.json'))) out.push(`no index.json in ${dir}`)
	let entries = m.entries ?? []
	// bench v2 lists the media in a file of their own (manifest.media), which the app doesn't fetch.
	if (m.media?.path && existsSync(join(dir, m.media.path))) {
		try {
			entries = [...entries, ...(JSON.parse(readFileSync(join(dir, m.media.path), 'utf8')).entries ?? [])]
		} catch (e) {
			out.push(`${m.media.path}: ${e.message}`)
		}
	}
	for (const f of entries) {
		const p = join(dir, f.path)
		if (!existsSync(p)) out.push(`missing: ${f.path}`)
		else if (f.size != null && statSync(p).size !== f.size) out.push(`wrong size: ${f.path} (${statSync(p).size}, manifest ${f.size})`)
		if (out.length >= MAX_PROBLEMS) {
			out.push('…')
			break
		}
	}
	return out
}

function send(req, res, file) {
	const size = statSync(file).size
	const ext = file.slice(file.lastIndexOf('.')).toLowerCase()
	res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream')
	res.setHeader('Accept-Ranges', 'bytes')
	res.setHeader('Cache-Control', 'no-cache')
	const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
	if (range) {
		const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
		const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
		if (start > end || start >= size) {
			res.statusCode = 416
			res.setHeader('Content-Range', `bytes */${size}`)
			return res.end()
		}
		res.statusCode = 206
		res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
		res.setHeader('Content-Length', String(end - start + 1))
		return createReadStream(file, { start, end }).pipe(res)
	}
	res.setHeader('Content-Length', String(size))
	if (req.method === 'HEAD') return res.end()
	createReadStream(file).pipe(res)
}

export function serveFolder(dir) {
	const root = normalize(dir + sep)
	return (req, res, next) => {
		let path
		try {
			path = decodeURIComponent((req.url ?? '/').split('?')[0])
		} catch {
			return next()
		}
		const file = normalize(join(root, path))
		if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return next()
		send(req, res, file)
	}
}

export function benchDataPlugin(env = process.env) {
	const where = benchData(env)
	const base = benchBase(env)
	const serve = (server, preview = false) => {
		if (!where.dir) return
		server.middlewares.use(base === './' ? '/data' : `${base}data`, guarded(server, serveFolder(where.dir), { preview }))
	}
	return {
		name: 'parasol-bench-data',
		config: () => ({ base, define: { __BENCH_DATA__: JSON.stringify(dataAddress(env)), __BENCH_MEDIA__: JSON.stringify(mediaAddress(env)) } }),
		configureServer(server) {
			serve(server)
			if (where.dir) {
				const problems = checkFolder(where.dir)
				const log = server.config.logger
				if (problems.length) log.warn(`[bench] ${where.dir} doesn’t match its manifest:\n  ${problems.join('\n  ')}`)
				else log.info(`[bench] data: ${where.dir} matches its manifest`)
			}
		},
		configurePreviewServer: (server) => serve(server, true),
	}
}
