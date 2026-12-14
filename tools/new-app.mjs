#!/usr/bin/env node
// Make a new app from the starter: `npm run new-app -- <name> [--title "My App"] [--no-install]`.
//
// Copies apps/starter to apps/<name> and changes the four things that must differ between apps
// (docs/start/quick-start.md): the package name, the dev server's port, the key the theme is saved
// under, and the title. Then runs `npm install` once, so package-lock.json lists the new app.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAME = /^[a-z][a-z0-9-]*$/
/** The ports a new app may take: above the repo's own apps. */
const PORTS = { from: 5400, to: 5999 }

/** "my-notes" → "My Notes". */
export const titleOf = (name) => name.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

/** Every four-digit number in an app's vite.config.ts, so the new app takes a port no other app asks for. */
export function usedPorts(root) {
	const apps = join(root, 'apps')
	const ports = new Set()
	for (const dir of readdirSync(apps)) {
		const config = join(apps, dir, 'vite.config.ts')
		if (!existsSync(config)) continue
		for (const m of readFileSync(config, 'utf8').matchAll(/\b(\d{4})\b/g)) ports.add(Number(m[1]))
	}
	return ports
}

function edit(file, changes) {
	let text = readFileSync(file, 'utf8')
	for (const [from, to] of changes) {
		if (!text.includes(from)) throw new Error(`${file} has no ${JSON.stringify(from)}: update tools/new-app.mjs to match the starter`)
		text = text.replaceAll(from, to)
	}
	writeFileSync(file, text)
}

/** Copy the starter to apps/<name> and make it an app of its own. Returns where it went and what it chose. */
export function makeApp({ root, name, title = titleOf(name) }) {
	if (!NAME.test(name)) throw new Error(`"${name}" can't be an app's name: use lowercase letters, digits and dashes, starting with a letter`)
	const to = join(root, 'apps', name)
	if (existsSync(to)) throw new Error(`apps/${name} already exists`)
	const used = usedPorts(root)
	let port = PORTS.from
	while (used.has(port)) port++
	if (port > PORTS.to) throw new Error(`no free port from ${PORTS.from} to ${PORTS.to}`)

	cpSync(join(root, 'apps', 'starter'), to, { recursive: true, filter: (src) => !/[\\/](node_modules|dist)$/.test(src) })

	const pkgFile = join(to, 'package.json')
	const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'))
	pkg.name = name
	pkg.description = `${title}, an app on Parasol UI.`
	writeFileSync(pkgFile, JSON.stringify(pkg, null, '\t') + '\n')

	edit(join(to, 'vite.config.ts'), [
		['|| 5345', `|| ${port}`],
		['localhost:5345', `localhost:${port}`],
		['-w starter', `-w ${name}`],
		['apps/starter/dist/', `apps/${name}/dist/`],
	])
	edit(join(to, 'src', 'theme-options.ts'), [["APP_KEY = 'parasol-starter'", `APP_KEY = '${name}'`]])
	edit(join(to, 'index.html'), [['<title>Parasol Starter</title>', `<title>${title}</title>`]])
	edit(join(to, 'src', 'App.svelte'), [['title="Parasol Starter"', `title="${title}"`]])
	return { dir: `apps/${name}`, port, title }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const args = process.argv.slice(2)
	const titleAt = args.indexOf('--title')
	const title = titleAt >= 0 ? args[titleAt + 1] : undefined
	const name = args.find((a, i) => !a.startsWith('--') && (titleAt < 0 || i !== titleAt + 1))
	if (!name) {
		console.error('Usage: npm run new-app -- <name> [--title "My App"] [--no-install]')
		process.exit(1)
	}
	const root = resolve(fileURLToPath(import.meta.url), '../..')
	try {
		const made = makeApp({ root, name, title })
		console.log(`Made ${made.dir} ("${made.title}", port ${made.port}).`)
		if (!args.includes('--no-install')) execFileSync('npm', ['install', '--ignore-scripts'], { cwd: root, stdio: 'inherit' })
		console.log(`\nRun it: npm run dev -w ${name}   (http://localhost:${made.port})`)
	} catch (e) {
		console.error(e instanceof Error ? e.message : e)
		process.exit(1)
	}
}
