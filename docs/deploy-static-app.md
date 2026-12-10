# Deploy a static app

How to put an app built on Parasol UI on the web as static files on Cloudflare: the app's HTML, JS
and CSS as a Worker's static assets, its data and media in an R2 bucket on a host of its own, each
file cached as long as it safely can be, text sent brotli-compressed, and deploys from CI that wait
for your approval. Parasol Bench (`apps/bench`) is deployed this way, and its deploy folder,
`apps/bench/deploy`, is the worked example: copy it and change `site.json`.

Static assets cost nothing on Workers' free plan. R2 storage is free up to 10 GB per account (all
buckets together), and so are the first 1 million writes and 10 million reads each month; past that
it's billed. Check what your account already stores (`npx wrangler r2 bucket info <bucket>` for
each) before you upload.

## What you need

- A Cloudflare account with the domain's zone on it (its nameservers are Cloudflare's).
- Wrangler, pinned in the deploy folder's own `package.json`, so the repo's install doesn't fetch it.
  Log in once in your own terminal: `npx wrangler login`.
- An app that builds and runs under a base path (below).

## 1. Build under a base path

The app may live at the root of its host or under a path (`/demo/`), and the path may change later.
Keep it in config, never in code:

- Set Vite's `base` from config (the bench reads `BENCH_BASE`). With `./` the build works from any
  folder; with a path, every asset's address is absolute, so it loads from any address under it.
- Use hash routes (`#/books`), or make every address under the base path serve the app's
  `index.html`. Hash routes need nothing from the host: a reload sends only the path.
- Give the app its data's address from config (the bench reads `BENCH_DATA_URL`), defaulting to a
  folder under the base path.
- Test the built app under a path that isn't the deployed one, served as the host serves it. The
  bench's is `apps/catalog/tests/bench-subpath.spec.ts`.

## 2. One config file

Every host and path the deploy uses comes from one file. The bench's `site.json`:

```json
{
	"worker": "parasol-bench",
	"host": "parasolui.thomasjfrank.com",
	"base": "/demo/",
	"repo": "https://github.com/TomFrankly/parasolui",
	"data": { "bucket": "parasol-bench-data", "host": "data.parasolui.thomasjfrank.com", "dataset": "bench-v2" }
}
```

`build.mjs` makes everything else from it: the Wrangler config, the `_headers` file, the data's
address (`https://<data host>/<dataset>`) and the root pages. Moving the app to another host or path
is a change to this file and a deploy. The account isn't in it: Wrangler takes it from your login
or from `CLOUDFLARE_ACCOUNT_ID`.

## 3. The Worker: static assets only

The Worker runs no code. Its Wrangler config (made by `build.mjs`):

```json
{
	"name": "parasol-bench",
	"compatibility_date": "2026-11-24",
	"assets": { "directory": "./public", "html_handling": "auto-trailing-slash", "not_found_handling": "404-page" },
	"routes": [{ "pattern": "parasolui.thomasjfrank.com", "custom_domain": true }],
	"workers_dev": false,
	"preview_urls": false
}
```

- `custom_domain: true` makes the DNS record and certificate for the host on the first deploy. Use
  a host that has no DNS record yet.
- `auto-trailing-slash` sends `/demo` to `/demo/` and `/demo/index.html` to `/demo/`.
- `404-page` answers any other address with the nearest `404.html` and a 404 status.
- Free-plan limits: 20,000 files, 25 MiB each. `build.mjs` stops if the site is over either.

## 4. Caching

Vite names every file under `assets/` by a hash of its content, so a file at an address never
changes. The pages are the only files whose content changes at the same address. The `_headers`
file in the site's root says so:

```
/demo/assets/*
  Cache-Control: public, max-age=31536000, immutable
/demo/
  Cache-Control: no-cache
/
  Cache-Control: no-cache
```

`no-cache` means "ask each time": the browser sends the ETag it has and gets a 304 when nothing
changed, so a deploy shows on the next visit. If two rules set the same header on a path, the
values are joined with a comma, so give each path one `Cache-Control`.

## 5. Compression

Cloudflare compresses text (HTML, JS, CSS, JSON, plain text) on its way out: brotli for browsers
that accept it, gzip for the rest. Pictures, video and fonts are already compressed and go as they
are. Nothing in the config turns this on. The edge compresses on the fly, at a lower brotli level
than a build step would: the bench's main script is 1,440 KB, and 454 KB as the edge sends it. Check
it with a request, not by reading the config:

```bash
curl -sI -H 'Accept-Encoding: br, gzip' https://parasolui.thomasjfrank.com/demo/ | grep -i -e content-encoding -e cache-control
```

`node apps/bench/deploy/check.mjs` makes these requests for the whole site, data host included,
and fails if a rule isn't met.

## 6. Data and media on R2

Large data goes in an R2 bucket on its own host (`data.<host>`), not in the static assets: it
doesn't count against the asset limits, a deploy never re-sends it, and its caching is its own.

- **Versions, uploaded once.** Each dataset version goes in a folder of its own (`bench-v2/`) and
  never changes after it's uploaded. A change is a new version and a change to `site.json`. That
  is what lets every file in it be cached for good, though its names have no hash. Only
  `manifest.json` and `index.json`, which name the rest, revalidate.
- **A manifest.** The version's `manifest.json` lists every file with its size and SHA-256. The
  upload script checks every file against it before it sends anything, skips a file the data host
  already has with the same bytes (its ETag is the file's MD5), refuses to overwrite one that
  differs, sends the manifest last, and checks every file it sent on the data host.
- **CORS.** The app fetches from another host, so the bucket allows the app's origin to `GET` and
  `HEAD` (and send `Range`, for video). Pictures in `<img>` don't need it; `fetch` does.

For the bench, once (`setup.mjs` makes the bucket if it's missing, sets its CORS rules and connects
the data host; Wrangler asks before it connects the domain):

```bash
cd apps/bench/deploy
npm ci --ignore-scripts
CLOUDFLARE_ZONE_ID=<the zone's id> node setup.mjs     # the id is on the zone's Overview page
node upload-data.mjs <dataset folder> --dry-run       # checks every file, shows what it would send
node upload-data.mjs <dataset folder>
```

Each run of `upload-data.mjs` sends only what's missing, so an interrupted upload is finished by
running it again.

By default Cloudflare's edge doesn't cache `.json` and `.txt` files; the browser still does, by
their `Cache-Control`. To cache them at the edge as well, add a Cache Rule for the data host in the
zone's Caching settings.

## 7. Deploy from CI, with approval

`.github/workflows/deploy-bench.yml` runs on a push to `main` that changes the app or the packages,
and on demand. It builds the site, deploys it with Wrangler, and runs `check.mjs`. It never uploads
data. The job runs in a GitHub environment that waits for a maintainer's approval and holds the
secrets, so a workflow on any other branch can't read them.

Set it up once:

1. **An API token.** In the Cloudflare dashboard: My Profile, API Tokens, Create Token, the "Edit
   Cloudflare Workers" template. Under Account Resources pick the account; under Zone Resources,
   only the zone the host is in. Copy the token when it's shown.
2. **The account id.** On the dashboard's Workers & Pages overview, or from `npx wrangler whoami`.
3. **The environment.** In the repo on GitHub: Settings, Environments, New environment, named
   `bench-deploy`. Tick "Required reviewers" and add yourself. Under "Deployment branches and
   tags", pick "Selected branches and tags" and add `main`.
4. **Its secrets**, in your own terminal (each command asks for the value, so it stays out of your
   shell history):

   ```bash
   gh secret set CLOUDFLARE_API_TOKEN --env bench-deploy --repo <owner>/<repo>
   gh secret set CLOUDFLARE_ACCOUNT_ID --env bench-deploy --repo <owner>/<repo>
   ```

Never put a token or an account id in the repo, a workflow file or a log. Wrangler's error messages
can include the account id; GitHub hides it in the job's log because it's a secret, and the upload
script takes it out of what it prints.

## 8. Measure it

The first-load spec measures the deployed app on a slow connection and CPU:

```bash
cd apps/catalog
FIRST_LOAD_URL=https://parasolui.thomasjfrank.com/demo/ PORT=5391 npx playwright test first-load --project load
```

It builds and serves nothing then: it opens the address, and reads the data's sizes from what the
browser received, from whatever host.
