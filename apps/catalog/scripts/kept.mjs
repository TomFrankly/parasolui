/**
 * What the catalog keeps between visits, on disk (apps/catalog/.kept/, not in git): the Views
 * sample data and the Cover example, as JSON, and the pictures in them as files. Every browser
 * that opens the catalog through this dev server sees the same copy, as with tasks.
 *
 *   GET    /__catalog/kept/data/<key>    the JSON, or 404
 *   PUT    /__catalog/kept/data/<key>    saves it (JSON, up to 20 MB)
 *   DELETE /__catalog/kept/data/<key>    forgets it
 *   POST   /__catalog/kept/files         a picture's bytes → { url }; named by its SHA-256, so the
 *                                        same picture is stored once
 *   GET    /__catalog/kept/files/<name>  the picture
 *
 * Changes come only from the catalog's own pages (the Origin is this server), and pictures only as
 * PNG, JPEG, WebP, GIF or AVIF, checked by their first bytes (no SVG: it can carry script).
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { guarded } from '@parasolui/ui/dev-guard'

const LIMIT = 20 * 1024 * 1024
const KEY = /^[a-z0-9-]{1,64}$/
const FILE = /^[0-9a-f]{64}\.(png|jpg|webp|gif|avif)$/
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }

/** The picture's kind from its first bytes, or null. */
export function sniff(b) {
	const at = (i, s) => b.subarray(i, i + s.length).toString('latin1') === s
	if (at(0, '\x89PNG\r\n\x1a\n')) return 'png'
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
	if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp'
	if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'gif'
	if (at(4, 'ftypavif') || at(4, 'ftypavis')) return 'avif'
	return null
}

/** Writes beside, then renames, so a reader never sees half a file. */
function put(file, data) {
	writeFileSync(`${file}.tmp`, data)
	renameSync(`${file}.tmp`, file)
}

export function keptPlugin(root) {
	const dir = join(root, '.kept')
	const files = join(dir, 'files')
	return {
		name: 'catalog-kept',
		configureServer(server) {
			mkdirSync(files, { recursive: true })
			const keep = (req, res) => {
				const send = (status, body, type = 'application/json') => {
					res.statusCode = status
					res.setHeader('content-type', type)
					res.setHeader('x-content-type-options', 'nosniff')
					res.setHeader('cache-control', type === 'application/json' ? 'no-store' : 'public, max-age=31536000, immutable')
					res.end(type === 'application/json' ? JSON.stringify(body) : body)
				}
				const path = (req.url ?? '').split('?')[0]
				const [, kind, name] = path.split('/')
				if (req.method === 'GET' && kind === 'files' && FILE.test(name ?? '')) {
					const f = join(files, name)
					return existsSync(f) ? send(200, readFileSync(f), TYPES[name.split('.')[1]]) : send(404, { error: 'No such picture' })
				}
				if (req.method === 'GET' && kind === 'data' && KEY.test(name ?? '')) {
					const f = join(dir, `${name}.json`)
					return existsSync(f) ? send(200, JSON.parse(readFileSync(f, 'utf8'))) : send(404, null)
				}
				let origin = ''
				try {
					origin = new URL(req.headers.origin ?? '').host
				} catch {
					origin = ''
				}
				if (!origin || origin !== req.headers.host) return send(403, { error: 'Only the catalog’s own pages can change what it keeps.' })
				if (req.method === 'DELETE' && kind === 'data' && KEY.test(name ?? '')) {
					rmSync(join(dir, `${name}.json`), { force: true })
					return send(200, { ok: true })
				}
				const chunks = []
				let size = 0
				req.on('data', (c) => {
					size += c.length
					if (size > LIMIT) req.destroy()
					else chunks.push(c)
				})
				req.on('end', () => {
					const body = Buffer.concat(chunks)
					try {
						if (req.method === 'PUT' && kind === 'data' && KEY.test(name ?? '')) {
							JSON.parse(body.toString('utf8'))
							put(join(dir, `${name}.json`), body)
							return send(200, { ok: true })
						}
						if (req.method === 'POST' && kind === 'files' && !name) {
							const ext = sniff(body)
							if (!ext) return send(415, { error: 'Only PNG, JPEG, WebP, GIF or AVIF pictures.' })
							const file = `${createHash('sha256').update(body).digest('hex')}.${ext}`
							if (!existsSync(join(files, file))) put(join(files, file), body)
							return send(200, { url: `/__catalog/kept/files/${file}` })
						}
						send(404, { error: 'Not here' })
					} catch (e) {
						send(400, { error: e.message })
					}
				})
			}
			server.middlewares.use('/__catalog/kept', guarded(server, keep))
		},
	}
}
