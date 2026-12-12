// Uploads a bench dataset version to R2, once. Every file is checked against the version's manifest
// (and its media list) before anything is sent; a file already on the data host at the same size
// and content is skipped, and one that differs stops the upload, since a version never changes
// once it's published (make a new version instead). The manifest and index go last, so a half-done
// upload is never one the app can open. Nothing is ever deleted. It first checks that the data host
// is connected to the bucket it writes to, since its checks read through that host. Run one upload
// at a time: two at once could both find a file missing and both write it.
//
//   node apps/bench/deploy/upload-data.mjs <dataset folder> [--dry-run] [--jobs 8]
//
// The bucket, the data host and the version's folder come from site.json; setup.mjs makes the
// bucket and its host. When site.json's data.media names an earlier version, the media list's files go
// to that version's folder, where most already are: only the new ones are sent. Wrangler must be logged in (`npx wrangler login`) or have
// CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID set.
import { spawn } from 'node:child_process'
import { stripVTControlCharacters } from 'node:util'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ENTRY_FILES, HERE, contentType, dataCacheControl, dataUrl, mediaUrl, readSite, redact } from './site.mjs'

/** Every file a dataset version holds: its manifest's entries, its media list's, and the manifest itself. */
export function datasetFiles(dir) {
	const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
	if (typeof manifest.version !== 'string' || !Array.isArray(manifest.entries)) throw new Error(`${dir}/manifest.json has no version or no entries`)
	let entries = manifest.entries
	if (manifest.media?.path) {
		const media = JSON.parse(readFileSync(join(dir, manifest.media.path), 'utf8'))
		entries = [...entries, ...(media.entries ?? []).map((e) => ({ ...e, media: true }))]
	}
	const seen = new Set()
	for (const e of entries) {
		if (typeof e.path !== 'string' || !/^[\w.-]+(\/[\w.-]+)*$/.test(e.path) || e.path.split('/').some((s) => s === '..' || s === '.')) throw new Error(`manifest: bad path ${JSON.stringify(e.path)}`)
		if (seen.has(e.path)) throw new Error(`manifest: ${e.path} is listed twice`)
		seen.add(e.path)
	}
	// The manifest itself has no entry of its own; it's checked by being parsed.
	const self = { path: 'manifest.json', size: statSync(join(dir, 'manifest.json')).size }
	return { version: manifest.version, entries: [...entries.filter((e) => e.path !== 'manifest.json'), self] }
}

/** Reads a file once for its SHA-256 (the manifest's check) and MD5 (what R2 gives as its ETag). */
export function digests(file) {
	return new Promise((done, fail) => {
		const sha = createHash('sha256')
		const md5 = createHash('md5')
		let size = 0
		createReadStream(file)
			.on('data', (b) => {
				sha.update(b)
				md5.update(b)
				size += b.length
			})
			.on('error', fail)
			.on('end', () => done({ size, sha256: sha.digest('hex'), md5: md5.digest('hex') }))
	})
}

/** What doesn't match the manifest: a missing file, a size or a SHA-256. */
export function localProblem(entry, got) {
	if (!got) return `missing: ${entry.path}`
	if (entry.size != null && got.size !== entry.size) return `wrong size: ${entry.path} (${got.size}, manifest ${entry.size})`
	if (entry.sha256 && got.sha256 !== entry.sha256) return `wrong SHA-256: ${entry.path}`
	return null
}

/**
 * What to do with a file, given what the data host has at its address: `upload` when it has
 * nothing, `skip` when it has the same bytes, and a conflict (a string) when it has something else.
 */
export function plan(local, remote) {
	if (!remote) return 'upload'
	const etag = remote.etag?.replace(/^W\//, '').replaceAll('"', '')
	if (remote.size === local.size && etag === local.md5) return 'skip'
	return `already on the data host, different (${remote.size} bytes, ETag ${remote.etag ?? 'none'}; here ${local.size} bytes, MD5 ${local.md5})`
}

/** Runs `run(item)` for each item, `jobs` at a time; resolves once all have finished, rejecting with the first failure. */
export async function pool(items, jobs, run) {
	let next = 0
	let failed = null
	const worker = async () => {
		while (next < items.length && !failed) {
			const item = items[next++]
			try {
				await run(item)
			} catch (e) {
				failed ??= e
			}
		}
	}
	await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, worker))
	if (failed) throw failed
}

/** The data host's size and ETag for a file, or null when it has none. A query string keeps the edge's cache out of it. */
async function head(url) {
	for (let tries = 1; ; tries++) {
		try {
			const res = await fetch(`${url}?check=${randomUUID()}`, { method: 'HEAD', headers: { 'accept-encoding': 'identity' } })
			if (res.status === 404) return null
			if (!res.ok) throw new Error(`HEAD ${url}: ${res.status}`)
			return { size: Number(res.headers.get('content-length')), etag: res.headers.get('etag') }
		} catch (e) {
			if (tries >= 3) throw new Error(`Couldn’t reach ${url} (${e.cause?.code ?? e.message}). Is the data host set up? See setup.mjs.`)
			await new Promise((r) => setTimeout(r, 500 * tries))
		}
	}
}

function wrangler(args) {
	const bin = join(HERE, 'node_modules/.bin/wrangler')
	if (!existsSync(bin)) throw new Error('Wrangler isn’t installed here: run `npm ci --ignore-scripts` in apps/bench/deploy')
	return new Promise((done, fail) => {
		const child = spawn(bin, args, { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'] })
		let out = ''
		child.stdout.on('data', (b) => (out += b))
		child.stderr.on('data', (b) => (out += b))
		child.on('error', fail)
		child.on('exit', (code) => (code === 0 ? done(out) : fail(new Error(`wrangler ${args.slice(0, 4).join(' ')} failed:\n${redact(out)}`))))
	})
}

/** The folder on the data host a file goes in: the media list's to data.media's version when site.json names one. */
export const folderOf = (site, e) => (e.media ? (site.data.media ?? site.data.dataset) : site.data.dataset)

async function put(site, dir, e) {
	const path = e.path
	const key = `${site.data.bucket}/${folderOf(site, e)}/${path}`
	for (let tries = 1; ; tries++) {
		try {
			return await wrangler(['r2', 'object', 'put', key, '--remote', '--file', join(dir, path), '--content-type', contentType(path), '--cache-control', dataCacheControl(path)])
		} catch (e) {
			if (tries >= 3) throw e
			await new Promise((r) => setTimeout(r, 2000 * tries))
		}
	}
}

/**
 * Whether `wrangler r2 bucket domain list <bucket>`'s output has `host` connected and turned on.
 * Each domain is a block of `label: value` lines, blocks separated by a blank line.
 */
export function servesHost(listing, host) {
	return stripVTControlCharacters(String(listing))
		.split(/\n\s*\n/)
		.map((block) => Object.fromEntries([...block.matchAll(/^\s*([a-z_]+):\s*(.*?)\s*$/gm)].map((m) => [m[1], m[2]])))
		.some((d) => d.domain === host && d.enabled === 'Yes')
}

const mib = (n) => `${(n / 1024 / 1024).toLocaleString('en-US', { maximumFractionDigits: 1 })} MiB`

export async function upload(dir, { site = readSite(), dryRun = false, jobs = 8, log = console.log } = {}) {
	const base = dataUrl(site)
	const { version, entries } = datasetFiles(dir)
	const urlOf = (e) => `${e.media ? mediaUrl(site) : base}/${e.path}`
	log(`${version}: ${entries.length} files, ${mib(entries.reduce((n, e) => n + (e.size ?? 0), 0))}, to ${base}/${mediaUrl(site) !== base ? ` (its media to ${mediaUrl(site)}/)` : ''}`)

	// 1. Every file matches the manifest, or nothing is sent.
	const local = new Map()
	const problems = []
	await pool(entries, 8, async (e) => {
		const file = join(dir, e.path)
		const got = existsSync(file) ? await digests(file) : null
		const problem = localProblem(e, got)
		if (problem) problems.push(problem)
		else local.set(e.path, got)
	})
	if (problems.length) throw new Error(`${dir} doesn’t match its manifest:\n  ${problems.sort().slice(0, 20).join('\n  ')}${problems.length > 20 ? `\n  … ${problems.length - 20} more` : ''}`)
	log(`Checked ${entries.length} files against the manifest`)

	// 2. The data host serves this bucket: what it says is "already there" is then what the bucket has.
	// Without this, a host serving another bucket (or none) would answer 404 for every file, and the
	// upload would write over whatever the named bucket holds at those keys.
	const listing = await wrangler(['r2', 'bucket', 'domain', 'list', site.data.bucket])
	if (!servesHost(listing, site.data.host)) throw new Error(`${site.data.host} isn’t connected to the bucket ${site.data.bucket} (or isn’t turned on), so the upload can’t tell what the bucket already holds. Run setup.mjs, or fix site.json.`)

	// 3. What the data host has already.
	const todo = []
	const conflicts = []
	await pool(entries, 32, async (e) => {
		const did = plan(local.get(e.path), await head(urlOf(e)))
		if (did === 'upload') todo.push(e)
		else if (did !== 'skip') conflicts.push(`${e.path}: ${did}`)
	})
	if (conflicts.length) throw new Error(`A published version never changes; make a new version (site.json's data.dataset) instead:\n  ${conflicts.sort().slice(0, 20).join('\n  ')}`)
	const bytes = todo.reduce((n, e) => n + local.get(e.path).size, 0)
	log(`${entries.length - todo.length} already there; ${todo.length} to upload (${mib(bytes)})`)
	if (dryRun || !todo.length) return { uploaded: dryRun ? [] : todo.map((e) => e.path), skipped: entries.length - todo.length, bytes: dryRun ? 0 : bytes }

	// 4. Upload: the manifest and index last.
	const last = todo.filter((e) => !e.media && ENTRY_FILES.includes(e.path)).sort((a, b) => (a.path === 'manifest.json') - (b.path === 'manifest.json'))
	const first = todo.filter((e) => !last.includes(e))
	let done = 0
	const each = async (e) => {
		await put(site, dir, e)
		if (++done % 250 === 0 || done === todo.length) log(`  ${done} / ${todo.length}`)
	}
	await pool(first, jobs, each)
	for (const p of last) await each(p)

	// 5. Every file sent is on the data host, whole.
	const wrong = []
	await pool(todo, 32, async (e) => {
		if (plan(local.get(e.path), await head(urlOf(e))) !== 'skip') wrong.push(e.path)
	})
	if (wrong.length) throw new Error(`Uploaded, but the data host doesn’t serve these whole yet:\n  ${wrong.slice(0, 20).join('\n  ')}`)
	log(`Uploaded ${todo.length} files (${mib(bytes)}); every one checked on the data host`)
	return { uploaded: todo.map((e) => e.path), skipped: entries.length - todo.length, bytes }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2)
	const dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--jobs')
	if (!dir) {
		console.error('Usage: node apps/bench/deploy/upload-data.mjs <dataset folder> [--dry-run] [--jobs 8]')
		process.exit(2)
	}
	const jobs = Number(args[args.indexOf('--jobs') + 1]) || 8
	try {
		await upload(resolve(dir), { dryRun: args.includes('--dry-run'), jobs })
	} catch (e) {
		console.error(redact(e.message))
		process.exit(1)
	}
}
