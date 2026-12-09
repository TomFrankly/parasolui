/**
 * Where Parasol Bench reads its data, as a Vite plugin.
 *
 * `BENCH_DATA_URL` is either an address (`https://…`, R2 later), which the app fetches from
 * directly, or a folder on this computer, which the dev server serves at `/data/` without copying
 * it. Unset, it's `~/Documents/Dev/test-data/bench/app`. On start the plugin checks the folder
 * against its manifest.json (every file there, with the size it lists) and prints what's missing or
 * the wrong size; the app checks each collection's hash again as it loads it.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, normalize, resolve, sep } from 'node:path'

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

/** Where the data is: `{ url }` for an address the app fetches, `{ dir }` for a folder served at /data. */
export function benchData(env = process.env) {
	const given = env.BENCH_DATA_URL?.trim()
	if (given && /^https?:\/\//i.test(given)) return { url: given.replace(/\/$/, '') }
	// A relative folder is from where npm was run (INIT_CWD), not the app's folder npm runs Vite in.
	const dir = given ? resolve(env.INIT_CWD ?? process.cwd(), given.replace(/^~(?=$|\/)/, homedir())) : join(homedir(), 'Documents/Dev/test-data/bench/app')
	return { dir }
}

/** What's wrong with a data folder, by its manifest: the problems, empty when it matches. */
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
	const want = [...Object.values(m.collections ?? {}).map((c) => ({ path: c.file, bytes: c.bytes })), ...(m.files ?? [])]
	for (const f of want) {
		const p = join(dir, f.path)
		if (!existsSync(p)) out.push(`missing: ${f.path}`)
		else if (f.bytes != null && statSync(p).size !== f.bytes) out.push(`wrong size: ${f.path} (${statSync(p).size}, manifest ${f.bytes})`)
		if (out.length >= 20) {
			out.push('…')
			break
		}
	}
	return out
}

/** Sends one file, with Range support so videos seek. */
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

/** The plugin: tells the app where the data is (`__BENCH_DATA__`) and serves a local folder at /data. */
export function benchDataPlugin() {
	const where = benchData()
	const serve = (server) => {
		if (!where.dir) return
		const root = normalize(where.dir + sep)
		server.middlewares.use('/data', (req, res, next) => {
			const path = decodeURIComponent((req.url ?? '/').split('?')[0])
			const file = normalize(join(root, path))
			if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return next()
			send(req, res, file)
		})
	}
	return {
		name: 'parasol-bench-data',
		config: () => ({ define: { __BENCH_DATA__: JSON.stringify(where.url ?? './data') } }),
		configureServer(server) {
			serve(server)
			if (where.dir) {
				const problems = checkFolder(where.dir)
				const log = server.config.logger
				if (problems.length) log.warn(`[bench] ${where.dir} doesn’t match its manifest:\n  ${problems.join('\n  ')}`)
				else log.info(`[bench] data: ${where.dir} matches its manifest`)
			}
		},
		configurePreviewServer: serve,
	}
}
