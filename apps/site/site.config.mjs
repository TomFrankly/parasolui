/**
 * Where the landing page's links go. The demo's path is relative, so the page works on any host
 * and under any base path. To move something, change it here or set the variable for the build
 * (`SITE_DEMO_URL=/bench/ npm run build -w site`); nothing else names a host or a path.
 */
const env = process.env
export const site = {
	/** The bench app. */
	DEMO_URL: env.SITE_DEMO_URL ?? './demo/',
	/** The hero's demos, each on a page of its own: this address with `?demo=<id>` (demos.html). */
	FULL_DEMO_URL: env.SITE_FULL_DEMO_URL ?? './demos.html',
	REPO_URL: env.SITE_REPO_URL ?? 'https://github.com/TomFrankly/parasolui',
	DOCS_URL: env.SITE_DOCS_URL ?? 'https://github.com/TomFrankly/parasolui#readme',
}
/**
 * Whether the packages are on npm. Off, the page tells nobody to `npm install`: the hero has no
 * install line and Get started shows how to run the repo instead. Turn it on for one build with
 * `SITE_PUBLISHED=true`.
 */
export const published = env.SITE_PUBLISHED === 'true'
