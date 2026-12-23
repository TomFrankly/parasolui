// Writes the Wrangler config, out/wrangler.json, from site.json. The deploy job runs this itself, from
// the checkout: Wrangler runs commands its config names and reads a .env beside it, so a config that
// came with the built files would let anything in the build use the deploy's token. The Worker script it
// names (worker/missing.mjs) is the checkout's too.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HERE, readSite, wranglerConfig } from './site.mjs'

export function writeConfig(site, outDir = join(HERE, 'out')) {
	mkdirSync(outDir, { recursive: true })
	writeFileSync(join(outDir, 'wrangler.json'), `${JSON.stringify(wranglerConfig(site, outDir), null, '\t')}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeConfig(readSite())
