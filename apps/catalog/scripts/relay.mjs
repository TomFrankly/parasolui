/**
 * The catalog's relay for @parasolui/sources: asks an API from the dev server for a source marked
 * `proxy` (one whose API doesn't let browsers call it, like the Cleveland Museum of Art's). The page posts
 * `{ url, method, headers, body }` to /__catalog/relay; main.ts hands that to `setSourceHost`.
 *
 * It is an open door unless it's narrow, so it:
 * - takes requests only from this machine's own pages (the Origin must be the dev server);
 * - asks only the HOSTS below, over https, with no user:password in the address;
 * - forwards only Accept and Content-Type (never cookies), follows no redirects;
 * - gives up after 15 s and refuses replies over 5 MB.
 * Only in `npm run dev`: a built catalog has no relay, and proxy sources say so.
 */
import { guarded } from '@parasolui/ui/dev-guard'

const HOSTS = new Set(['openaccess-api.clevelandart.org'])
const TIMEOUT = 15_000
const REPLY_MAX = 5_000_000
const BODY_MAX = 64_000
const FORWARD = ['accept', 'content-type']

export function relayPlugin() {
	const local = (host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '')
	return {
		name: 'catalog-relay',
		apply: 'serve',
		configureServer(server) {
			const relay = async (req, res) => {
				const send = (status, body, type = 'application/json') => {
					res.statusCode = status
					res.setHeader('content-type', type)
					res.end(typeof body === 'string' ? body : JSON.stringify(body))
				}
				let origin
				try {
					origin = new URL(req.headers.origin ?? '')
				} catch {
					return send(403, { error: 'The relay answers only this catalog’s own pages.' })
				}
				if (req.method !== 'POST' || origin.host !== req.headers.host || !local(req.headers.host)) return send(403, { error: 'The relay answers only this catalog’s own pages.' })
				let raw = ''
				for await (const chunk of req) {
					raw += chunk
					if (raw.length > BODY_MAX) return send(413, { error: 'Request too big.' })
				}
				let ask
				try {
					ask = JSON.parse(raw)
				} catch {
					return send(400, { error: 'Not JSON.' })
				}
				let url
				try {
					url = new URL(String(ask.url))
				} catch {
					return send(400, { error: 'Not an address.' })
				}
				if (url.protocol !== 'https:' || url.username || url.password || !HOSTS.has(url.hostname)) return send(403, { error: `The relay doesn’t ask ${url.hostname}.` })
				const method = ask.method === 'POST' ? 'POST' : 'GET'
				const headers = Object.fromEntries(Object.entries(ask.headers ?? {}).filter(([k, v]) => FORWARD.includes(k.toLowerCase()) && typeof v === 'string'))
				try {
					const r = await fetch(url, { method, headers, body: method === 'POST' && typeof ask.body === 'string' ? ask.body : undefined, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) })
					const text = await r.text()
					if (text.length > REPLY_MAX) return send(502, { error: 'The reply was too big to read.' })
					if (r.headers.get('retry-after')) res.setHeader('retry-after', r.headers.get('retry-after'))
					send(r.status, text, r.headers.get('content-type') ?? 'application/json')
				} catch {
					send(502, { error: `Couldn’t reach ${url.hostname}.` })
				}
			}
			server.middlewares.use('/__catalog/relay', guarded(server, relay))
		},
	}
}
