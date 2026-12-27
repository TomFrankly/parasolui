/**
 * The museum data (pages/Collection.svelte, the icon picker's Artworks source, the sample pages):
 * 400 public-domain works from The Met's Open Access collection (CC0) with their artists,
 * departments and subjects, and the Project Gutenberg books their pages quote. It isn't in the repo;
 * scripts/museum/ fetches and builds it into apps/catalog/.data/museum/app (fetch.mjs there says how),
 * and the dev server serves that folder read-only:
 *
 *   GET /__catalog/museum/<file>.json     artworks, artists, departments, tags, books, bodies, media, index
 *   GET /__catalog/museum/media/<file>    a picture: <id>-<n>.webp (up to 2048 wide), <id>-<n>-thumb.webp (640)
 *   GET /__catalog/museum/mosaic/<id>.png a work's main picture as 32 × 32 pixel art (the icon picker's Pixel art)
 *
 * The build writes each picture's address as `./data/media/…` (where a static copy of the folder is
 * served from); every JSON file is sent with those addresses already pointing here, so a row's image
 * and a page's figures load from this dev server as they are.
 *
 * The files never change, so each is sent with an ETag and cached for good (`immutable`), JSON for
 * a day. A mosaic is made once with ImageMagick (`magick`, which the build needs too) and kept in
 * node_modules/.cache; without it the work's thumbnail is sent in its place.
 *
 * MUSEUM_DIR names another folder (a built `app/` folder itself). Without the folder every request
 * is a 404, and the Collection page says how to get the data.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { rename } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join, resolve, sep } from 'node:path'
import { guarded } from '@parasolui/ui/dev-guard'

export const MUSEUM_DIR = process.env.MUSEUM_DIR || new URL('../.data/museum/app', import.meta.url).pathname
const PATH = /^\/(?:[\w-]+\.json|media\/[\w-]+\.(?:webp|jpg|jpeg|png)|mosaic\/\d{1,9}\.png)$/
/** A mosaic's side, in pixels: big enough to tell the work, small enough to read as pixel art. */
const MOSAIC = 32
const TYPES = { json: 'application/json', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' }

export function museumPlugin(dir = MUSEUM_DIR, base = '/__catalog/museum', cache = join(process.cwd(), 'node_modules/.cache/museum-mosaics')) {
	const root = resolve(dir)
	/** Mosaics being made, so two requests for one wait on the same magick. */
	const making = new Map()
	/** A work's mosaic, made on first ask; its thumbnail when it can't be made. */
	function mosaic(id) {
		const thumb = join(root, 'media', `${id}-0-thumb.webp`)
		const out = join(cache, `${id}-${MOSAIC}.png`)
		if (existsSync(out)) return Promise.resolve(out)
		if (!existsSync(thumb)) return Promise.resolve(null)
		if (!making.has(id)) {
			mkdirSync(cache, { recursive: true })
			const tmp = `${out}.${process.pid}.tmp.png`
			const job = new Promise((done) => {
				const args = [thumb, '-resize', `${MOSAIC}x${MOSAIC}^`, '-gravity', 'center', '-extent', `${MOSAIC}x${MOSAIC}`, '+dither', '-colors', '24', tmp]
				execFile('magick', args, (err) => {
					if (err) return done(thumb)
					rename(tmp, out).then(() => done(out), () => done(thumb))
				})
			}).finally(() => making.delete(id))
			making.set(id, job)
		}
		return making.get(id)
	}
	/** Each JSON file with its picture addresses rewritten, kept while the file is unchanged. */
	const rewritten = new Map()
	function json(file, tag) {
		const kept = rewritten.get(file)
		if (kept?.tag === tag) return kept.body
		const body = Buffer.from(readFileSync(file, 'utf8').replaceAll('"./data/', `"${base}/`))
		rewritten.set(file, { tag, body })
		return body
	}

	function send(req, res, file) {
		const st = statSync(file)
		const tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`
		const ext = file.slice(file.lastIndexOf('.') + 1)
		res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream')
		res.setHeader('Cache-Control', ext === 'json' ? 'max-age=86400' : 'public, max-age=31536000, immutable')
		res.setHeader('ETag', tag)
		res.setHeader('Last-Modified', st.mtime.toUTCString())
		if (req.headers['if-none-match'] === tag) {
			res.statusCode = 304
			return res.end()
		}
		if (ext === 'json') {
			const body = json(file, tag)
			res.setHeader('Content-Length', body.length)
			return res.end(req.method === 'HEAD' ? undefined : body)
		}
		res.setHeader('Content-Length', st.size)
		if (req.method === 'HEAD') return res.end()
		createReadStream(file).pipe(res)
	}

	return {
		name: 'parasol-catalog-museum',
		configureServer(server) {
			const answer = (req, res, next) => {
				if (req.method !== 'GET' && req.method !== 'HEAD') return next()
				const path = (req.url ?? '').split('?')[0]
				const missing = () => {
					res.statusCode = 404
					res.end()
				}
				// Names are letters, digits, _ and -, so nothing can climb out of the folder (no `..`, no %-escapes).
				if (!PATH.test(path)) return missing()
				const id = path.match(/^\/mosaic\/(\d+)\.png$/)?.[1]
				if (id) {
					void mosaic(id).then((file) => (file ? send(req, res, file) : missing()))
					return
				}
				const file = resolve(join(root, path))
				if (!file.startsWith(root + sep) || !existsSync(file)) return missing()
				send(req, res, file)
			}
			server.middlewares.use(base, guarded(server, answer))
		},
	}
}
