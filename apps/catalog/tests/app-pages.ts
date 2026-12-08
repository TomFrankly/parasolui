import { existsSync, readFileSync } from 'node:fs'

/**
 * Pages an app adds to the catalog through `src/private/` (extras.svelte.ts), for the page sweeps
 * (rule 90's pane heads, rule 93's switchers, rule 106's pane lines) to check too. They're listed in
 * `tests/private/pages.json` when the app is there; without it the sweeps check the catalog's own pages.
 */
type Pages = { tabs?: [string, string][]; paneHeads?: [string, string][]; paneLines?: [string, string][] }
const file = new URL('./private/pages.json', import.meta.url)
export const appPages: Pages = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
