/**
 * Where the landing page's links go. The demo's path is relative, so the page works on any host
 * and under any base path. To move something, change it here or set the variable for the build
 * (`SITE_DEMO_URL=/bench/ npm run build -w site`); nothing else names a host or a path.
 */
const env = process.env
export const site = {
	/** The bench app. */
	DEMO_URL: env.SITE_DEMO_URL ?? './demo/',
	REPO_URL: env.SITE_REPO_URL ?? 'https://github.com/TomFrankly/parasolui',
	DOCS_URL: env.SITE_DOCS_URL ?? 'https://github.com/TomFrankly/parasolui#readme',
}
