// palette-data: the colours of drawn sample scenes (pictures, not UI)
/**
 * Pictures the catalog's examples use: drawn scenes as SVG data URLs, so the examples (and their
 * tests) work offline. Each has one subject off-centre (a lighthouse, a sun, a boat), so framing on
 * a focal point is easy to see. The picker's own offline source is Gradients (@parasolui/ui/picture).
 */
import type { Picture } from '@parasolui/ui/picture'

const svg = (w: number, h: number, body: string) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`)}`

const scene = (title: string, body: string, w = 1600, h = 1000): Picture => ({
	src: svg(w, h, body),
	title,
	width: w,
	height: h,
	type: 'image/svg+xml',
	credit: { text: 'Parasol UI catalog', license: 'CC0' },
	source: 'Samples',
})

export const LIGHTHOUSE = scene(
	'Lighthouse at dusk',
	`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a67"/><stop offset=".6" stop-color="#e98a6b"/><stop offset="1" stop-color="#f6c28b"/></linearGradient></defs>
	<rect width="1600" height="1000" fill="url(#s)"/><rect y="640" width="1600" height="360" fill="#33506e"/>
	<path d="M0 700 Q400 660 800 700 T1600 690 V1000 H0Z" fill="#284360"/>
	<path d="M1080 660 L1500 660 L1600 760 L980 760Z" fill="#3b3a3f"/>
	<rect x="1220" y="330" width="70" height="330" fill="#f4efe6"/><rect x="1220" y="400" width="70" height="40" fill="#c8453b"/><rect x="1220" y="520" width="70" height="40" fill="#c8453b"/>
	<rect x="1205" y="300" width="100" height="34" fill="#2f2f35"/><circle cx="1255" cy="285" r="26" fill="#ffe9a8"/>
	<path d="M1255 285 L1600 200 L1600 370Z" fill="#ffe9a8" opacity=".35"/>`,
)

export const HARBOUR = scene(
	'Red boat in a harbor',
	`<rect width="1600" height="1000" fill="#bcd9ea"/><rect y="560" width="1600" height="440" fill="#3f7fa6"/>
	<path d="M0 560 L300 380 L560 560Z" fill="#6c8f6a"/><path d="M380 560 L760 300 L1100 560Z" fill="#587a57"/>
	<path d="M420 640 H700 L660 700 H460Z" fill="#c8453b"/><rect x="545" y="520" width="8" height="120" fill="#3a3a3a"/><path d="M553 525 L640 620 H553Z" fill="#f4efe6"/>`,
)

/** A picture as Commons describes one, for the details examples (no network). */
export const COMMONS_LIKE: Picture = {
	src: LIGHTHOUSE.src,
	title: 'Lindesnes fyr at dusk',
	credit: { text: 'Jane Doe', url: 'https://commons.wikimedia.org/wiki/File:Example.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0' },
	page: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
	source: 'Wikimedia Commons',
	width: 4032,
	height: 2268,
	type: 'image/jpeg',
	size: 2_516_582,
}
