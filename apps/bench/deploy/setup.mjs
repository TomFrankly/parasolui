// One-time setup of the data host, from site.json: makes the R2 bucket (if it isn't there), sets its
// CORS rules to the app's origin, and connects the data host to it. Run it again after changing
// site.json's host or data host. It never deletes anything.
//
//   CLOUDFLARE_ZONE_ID=<the zone's id> node apps/bench/deploy/setup.mjs [--dry-run]
//
// The zone id is on the zone's Overview page in the Cloudflare dashboard. Keep it out of the repo.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HERE, corsRules, readSite, redact } from './site.mjs'

const site = readSite()
const dryRun = process.argv.includes('--dry-run')
const bin = join(HERE, 'node_modules/.bin/wrangler')

/** Runs Wrangler where you can answer it: it asks before it connects a domain. */
function wrangler(args, { quiet = false } = {}) {
	if (dryRun && !quiet) {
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
const exists = (await wrangler(['r2', 'bucket', 'info', bucket], { quiet: true })) === 0
if (!exists && (await wrangler(['r2', 'bucket', 'create', bucket])) !== 0) process.exit(1)

const dir = mkdtempSync(join(tmpdir(), 'bench-cors-'))
try {
	const file = join(dir, 'cors.json')
	writeFileSync(file, JSON.stringify(corsRules(site), null, '\t'))
	if (dryRun) console.log(`CORS rules: ${JSON.stringify(corsRules(site))}`)
	if ((await wrangler(['r2', 'bucket', 'cors', 'set', bucket, '--file', file, '--force'])) !== 0) process.exit(1)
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
