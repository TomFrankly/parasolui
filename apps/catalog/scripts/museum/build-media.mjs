#!/usr/bin/env node
/**
 * The museum data, step 2 of 3 (fetch.mjs says how to run all three): the pictures, each work's main picture and up to three more views of it, from The Met's
 * originals, as WebP in two sizes under <MUSEUM_DATA>/app/media/:
 *
 * - <id>-<n>.webp: at most 2048 wide (2560 tall), for the page cover and the lightbox;
 * - <id>-<n>-thumb.webp: at most 640 on its long side, for cards, table cells and the page's figures.
 *
 * Writes <MUSEUM_DATA>/app/media.json (each work's pictures with their sizes). A picture already made
 * is kept, so a second run only makes what's new. Needs ImageMagick 7 (`magick`) with WebP.
 *
 *   node apps/catalog/scripts/museum/build-media.mjs [--more 3]
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { DATA } from './fetch.mjs'

const run = promisify(execFile)
const RAW = join(DATA, 'raw', 'objects')
const OUT = join(DATA, 'app', 'media')
const i = process.argv.indexOf('--more')
const MORE = i > 0 ? Number(process.argv[i + 1]) : 3
const LARGE = '2048x2560>'
const THUMB = '640x640>'

mkdirSync(OUT, { recursive: true })

async function download(url) {
	for (let attempt = 0; attempt < 4; attempt++) {
		const res = await fetch(url, { headers: { 'user-agent': 'parasol-museum-demo/0.1' } })
		if (res.ok) return Buffer.from(await res.arrayBuffer())
		if (res.status === 404) return null
		await new Promise((done) => setTimeout(done, 3000 * (attempt + 1)))
	}
	return null
}

/** Runs ImageMagick on a buffer (stdin), writing `to`. */
function magick(input, args, to) {
	return new Promise((resolve, reject) => {
		const child = execFile('magick', ['-', '-auto-orient', '-strip', ...args, to], { maxBuffer: 64 << 20 }, (err) => (err ? reject(err) : resolve()))
		child.stdin.end(input)
	})
}
async function sizeOf(file) {
	const { stdout } = await run('magick', ['identify', '-format', '%w %h', file])
	const [width, height] = stdout.trim().split(' ').map(Number)
	return { width, height }
}

/** One picture: both sizes, made from the original once. */
async function picture(id, n, url) {
	const large = join(OUT, `${id}-${n}.webp`)
	const thumb = join(OUT, `${id}-${n}-thumb.webp`)
	if (!existsSync(large) || !existsSync(thumb)) {
		const original = await download(url)
		if (!original) return null
		await magick(original, ['-resize', LARGE, '-quality', '82'], large)
		await magick(original, ['-resize', THUMB, '-quality', '78'], thumb)
	}
	return { n, src: `media/${id}-${n}.webp`, thumb: `media/${id}-${n}-thumb.webp`, ...(await sizeOf(large)), size: statSync(large).size, original: url }
}

const objects = readdirSync(RAW)
	.filter((f) => f.endsWith('.json'))
	.map((f) => JSON.parse(readFileSync(join(RAW, f), 'utf8')))
const out = {}
let done = 0
let bytes = 0
const queue = [...objects]
async function worker() {
	for (let o = queue.shift(); o; o = queue.shift()) {
		const urls = [o.primaryImage, ...(o.additionalImages ?? []).slice(0, MORE)].filter(Boolean)
		const pics = []
		for (const [n, url] of urls.entries()) {
			try {
				const p = await picture(o.objectID, n, url)
				if (p) pics.push(p)
			} catch (e) {
				console.warn(`\n${o.objectID}-${n}: ${e.message.split('\n')[0]}`)
			}
		}
		if (pics.length) out[o.objectID] = pics
		for (const p of pics) bytes += p.size
		process.stdout.write(`\rpictures: ${++done}/${objects.length}  `)
	}
}
await Promise.all(Array.from({ length: 4 }, worker))
writeFileSync(join(DATA, 'app', 'media.json'), JSON.stringify(out))
const count = Object.values(out).reduce((n, p) => n + p.length, 0)
console.log(`\n${count} pictures for ${Object.keys(out).length} works, ${(bytes / 1e6).toFixed(0)} MB at full size`)
