// One-time setup of the data host, from site.json: makes the R2 bucket, sets its CORS rules to the
// app's origin (replacing any rules the bucket had), puts a robots.txt at its root that keeps search
// engines out (the data is the demo's, not pages of its own), and connects the data host to it,
// which makes the bucket's contents public at that host. Run it again with --existing after changing site.json's
// host.
//
//   CLOUDFLARE_ZONE_ID=<the zone's id> node apps/bench/deploy/setup.mjs [--dry-run] [--existing]
//
// If the bucket already exists, it stops and shows the bucket's CORS rules and domains: a typo or
// a copied site.json could name a private bucket. Pass --existing to set up that bucket anyway.
// It deletes no bucket and no object. The zone id is on the zone's Overview page in the Cloudflare
// dashboard. Keep it out of the repo.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DATA_ROBOTS, HERE, corsRules, readSite, redact } from './site.mjs'

const site = readSite()
const dryRun = process.argv.includes('--dry-run')
const existing = process.argv.includes('--existing')
const bin = join(HERE, 'node_modules/.bin/wrangler')
if (!existsSync(bin)) {
	console.error('Wrangler isn’t installed here: run `npm ci --ignore-scripts` in apps/bench/deploy')
	process.exit(2)
}

/** Runs Wrangler where you can answer it: it asks before it connects a domain. `read` runs even in a dry run. */
function wrangler(args, { quiet = false, read = false } = {}) {
	if (dryRun && !read) {
		console.log(`would run: wrangler ${args.join(' ').replace(/--zone-id \S+/, '--zone-id <zone>')}`)
		return Promise.resolve(0)
	}
	return new Promise((done, fail) => {
		const child = spawn(bin, args, { cwd: HERE, stdio: quiet ? 'ignore' : 'inherit' })
		child.on('error', fail)
		child.on('exit', (code) => done(code))
	})
}

const zone = process.env.CLOUDFLARE_ZONE_ID?.trim()
if (!zone && !dryRun) {
	console.error('Set CLOUDFLARE_ZONE_ID to the id of the zone the data host is in (its Overview page in the dashboard).')
	process.exit(2)
}

const bucket = site.data.bucket
const exists = (await wrangler(['r2', 'bucket', 'info', bucket], { quiet: true, read: true })) === 0
if (exists && !existing) {
	console.error(`The bucket ${bucket} already exists. Its CORS rules and custom domains now:`)
	await wrangler(['r2', 'bucket', 'cors', 'list', bucket], { read: true })
	await wrangler(['r2', 'bucket', 'domain', 'list', bucket], { read: true })
	console.error(`\nSetting it up would replace those CORS rules and make its contents public at https://${site.data.host}/.`)
	console.error('If that is the bucket you mean, run again with --existing. Otherwise fix data.bucket in site.json.')
	process.exit(1)
}
if (!exists && (await wrangler(['r2', 'bucket', 'create', bucket])) !== 0) process.exit(1)

const dir = mkdtempSync(join(tmpdir(), 'bench-cors-'))
try {
	const file = join(dir, 'cors.json')
	writeFileSync(file, JSON.stringify(corsRules(site), null, '\t'))
	if (dryRun) console.log(`CORS rules: ${JSON.stringify(corsRules(site))}`)
	if ((await wrangler(['r2', 'bucket', 'cors', 'set', bucket, '--file', file, '--force'])) !== 0) process.exit(1)
	const robots = join(dir, 'robots.txt')
	writeFileSync(robots, DATA_ROBOTS)
	if ((await wrangler(['r2', 'object', 'put', `${bucket}/robots.txt`, '--remote', '--file', robots, '--content-type', 'text/plain', '--cache-control', 'public, max-age=86400'])) !== 0) process.exit(1)
} finally {
	rmSync(dir, { recursive: true, force: true })
}

// Wrangler asks before it connects the domain; it stops if the host already has a DNS record.
const added = await wrangler(['r2', 'bucket', 'domain', 'add', bucket, '--domain', site.data.host, '--zone-id', zone ?? '<zone>', '--min-tls', '1.2'])
if (added !== 0) {
	console.error(redact(`Connecting ${site.data.host} failed (see above). If it's already connected, that's fine.`))
	process.exit(1)
}
console.log(`Bucket ${bucket} is served at https://${site.data.host}/, to ${site.host}`)
