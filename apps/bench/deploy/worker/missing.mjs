// The site's Worker script. Cloudflare runs it only for an address no file matches: files are served
// without it. It answers with the site's 404 page and `no-store`, which the `_headers` file can't do:
// a rule there goes by address alone, so the year-long caching of the hashed files' folder would also
// go on a file that isn't there. One asked for while a deploy is still spreading would then stay
// missing in that browser for a year.
//
// It has no imports: Wrangler uploads this file as it is (`no_bundle` in site.mjs).

/** Set where the 404 page's answer has none; the same as in site.mjs's `_headers`. */
const DEFAULTS = {
	'Content-Security-Policy': "frame-ancestors 'self'",
	'Strict-Transport-Security': 'max-age=86400',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
}

const plain = (text, status, headers) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } })

/** The 404 page's answer, with the headers `_headers` gives every page; plain text if the page can't be read. */
async function notFoundPage(request, env) {
	try {
		// `/404` is 404.html's address (html_handling). A request of its own, so the visitor's
		// If-None-Match can't turn it into an empty 304.
		const page = await env.ASSETS.fetch(new Request(new URL('/404', request.url)))
		if (page.ok) return new Response(page.body, { status: 404, headers: page.headers })
	} catch {
		// Below: a visitor gets the right status and caching even then.
	}
	return plain('Not found\n', 404)
}

export default {
	async fetch(request, env) {
		const read = request.method === 'GET' || request.method === 'HEAD'
		const answer = read ? await notFoundPage(request, env) : plain('Method not allowed\n', 405, { Allow: 'GET, HEAD' })
		const { headers } = answer
		headers.set('Cache-Control', 'no-store')
		// What the page's file has and a missing address doesn't.
		for (const name of ['ETag', 'Last-Modified', 'CF-Cache-Status']) headers.delete(name)
		headers.set('X-Robots-Tag', 'noindex')
		headers.set('X-Content-Type-Options', 'nosniff')
		for (const [name, value] of Object.entries(DEFAULTS)) if (!headers.has(name)) headers.set(name, value)
		return request.method === 'HEAD' ? new Response(null, answer) : answer
	},
}
