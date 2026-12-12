/**
 * Where the landing page's links go. The demo's path is relative, so the page works on any host
 * and under any base path. To move something, change it here or set the variable for the build
 * (`SITE_DEMO_URL=/bench/ npm run build -w site`); nothing else names a host or a path.
 * SITE_URL is the one absolute address: search engines and link previews need one for the page's
 * canonical link and its share image.
 */
const env = process.env
export const site = {
	/** The page's own address, with its trailing slash (canonical link, Open Graph, structured data). */
	SITE_URL: env.SITE_URL ?? 'https://parasolui.thomasjfrank.com/',
	/** The bench app. */
	DEMO_URL: env.SITE_DEMO_URL ?? './demo/',
	/** The hero's demos, each on a page of its own: this address with `?demo=<id>` (demos.html). */
	FULL_DEMO_URL: env.SITE_FULL_DEMO_URL ?? './demos.html',
	REPO_URL: env.SITE_REPO_URL ?? 'https://github.com/TomFrankly/parasolui',
	/** The docs as one Markdown index for agents, absolute because the Agent prompt is pasted elsewhere. */
	AGENT_DOCS_URL: env.SITE_AGENT_DOCS_URL ?? `${env.SITE_URL ?? 'https://parasolui.thomasjfrank.com/'}docs/index.md`,
	DOCS_URL: env.SITE_DOCS_URL ?? 'https://github.com/TomFrankly/parasolui#readme',
	/** The catalog: every part, rule, theme and token with live examples. The dev server serves it at ./catalog/. */
	CATALOG_URL: env.SITE_CATALOG_URL ?? 'https://github.com/TomFrankly/parasolui/tree/main/apps/catalog',
}
/**
 * Whether the packages are on npm. Off, the page tells nobody to `npm install`: the hero has no
 * install line and Get started shows how to run the repo instead. Turn it on for one build with
 * `SITE_PUBLISHED=true`.
 */
export const published = env.SITE_PUBLISHED === 'true'
