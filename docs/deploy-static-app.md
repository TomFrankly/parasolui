# Deploy a static app

How to put an app built on Parasol UI on the web as static files on Cloudflare: the app's HTML, JS
and CSS as a Worker's static assets, its data and media in an R2 bucket on a host of its own, each
file cached as long as it safely can be, text sent brotli-compressed, and deploys from CI that wait
for your approval. Parasol Bench (`apps/bench`) is deployed this way, and its deploy folder,
`apps/bench/deploy`, is the worked example. To use it for another app, see
[What to change for your app](#what-to-change-for-your-app).

Static assets cost nothing on Workers' free plan. Only an address with no file behind it runs the
Worker's script, and the free plan has 100,000 of those a day, for all the account's Workers
together. R2 storage is free up to 10 GB per account (all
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
	"data": { "bucket": "parasol-bench-data", "host": "data.parasolui.thomasjfrank.com", "dataset": "bench-v3" }
}
```

`build.mjs` makes everything else from it: the Wrangler config, the `_headers` file, the data's
address (`https://<data host>/<dataset>`) and the root pages. Moving the app to another host or path
is a change to this file and a deploy. The account isn't in it: Wrangler takes it from your login
or from `CLOUDFLARE_ACCOUNT_ID`.

## 3. The Worker: static assets and one small script

Cloudflare serves the files itself. The Worker's script runs only for an address that has no file.
The Wrangler config (made by `build.mjs`):

```json
{
	"name": "parasol-bench",
	"main": "../worker/missing.mjs",
	"no_bundle": true,
	"find_additional_modules": false,
	"compatibility_date": "2026-11-24",
	"assets": {
		"directory": "./public",
		"binding": "ASSETS",
		"html_handling": "auto-trailing-slash",
		"not_found_handling": "none"
	},
	"routes": [{ "pattern": "parasolui.thomasjfrank.com", "custom_domain": true }],
	"workers_dev": false,
	"preview_urls": false
}
```

- `custom_domain: true` makes the DNS record and certificate for the host on the first deploy. Use
  a host that has no DNS record yet.
- `auto-trailing-slash` sends `/demo` to `/demo/` and `/demo/index.html` to `/demo/`.
- `not_found_handling: none` sends any other address to the script,
  `apps/bench/deploy/worker/missing.mjs`. It answers with the site's `404.html`, a 404 status and
  `Cache-Control: no-store` ([why](#a-missing-file-is-never-cached)). Don't use `404-page` here:
  Cloudflare then answers someone who opens the address in a tab without running the script.
- `binding` is how the script reads `404.html`. Leave `run_worker_first` out: the script would run
  for files too, and count toward the daily limit.
- `no_bundle` and `find_additional_modules: false` upload the script as it is and nothing else. It
  has no imports, so there's nothing to bundle.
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
/demo/*
  X-Robots-Tag: noindex
```

The last rule keeps the demo out of search results: it's an app of sample data, and the landing
page at `/` is what a search should find (`sitemap.xml` lists only that page). Crawlers and agents can still read it. To keep the whole host out of search while a site isn't ready to be found, set `"search": false` in `site.json`: every page is then sent with that header and the sitemap lists nothing.

`no-cache` means the browser may keep the page but must ask before it uses it again, so a deploy
shows on the next visit. The pages are sent without an `ETag` or `Last-Modified`, though, so the
browser has nothing to ask with: it downloads the page again on each visit (a few KB). Only the
hashed files carry an ETag, and those are never asked about again anyway. Rules for `/index.html` or `/404.html`
would never apply: those addresses redirect to the folder, so `_headers` names only the folders. If two rules set the same header on a path, the
values are joined with a comma, so give each path one `Cache-Control`.

### A missing file is never cached

`_headers` goes by the address, not by whether the file exists. If the Worker has no script, a file
missing under `/demo/assets/` answers 404 with the year-long `Cache-Control` of that folder. That
happens for real: a deploy takes a few seconds to reach every Cloudflare location, so a browser can
get the new page from one and ask another, still on the old version, for a script it doesn't have.
The browser would then keep that 404 for a year, and the app would stay broken there.

The Worker's script prevents it. Cloudflare doesn't apply `_headers` to a script's answers, so a
missing file gets only the `no-store` the script sets, and the next visit asks for it again. The
script copies the other headers from the 404 page, so a rule for `/*` still reaches every 404. Past
the free plan's daily limit, Cloudflare answers missing addresses with an error page of its own,
and the site's files are still served.

### Security headers

The bench sends these on every path, and its Worker's script puts them on the answers it makes
itself:

```
/*
  Content-Security-Policy: frame-ancestors 'self'
  Strict-Transport-Security: max-age=86400
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
```

`frame-ancestors` keeps another site from putting your app in a frame and tricking someone into
clicking in it. `Strict-Transport-Security` makes a browser use only https for the host, for a day
after each visit. It can't be taken back before that time is up, so start short and raise it once
https has worked for a while. Add `includeSubDomains` or `preload` only when every site under the
domain is yours and on https.

The bench holds sample data and signs nobody in. An app that does either adds more to its
`Content-Security-Policy`: `base-uri 'self'; object-src 'none'; frame-ancestors 'self'` to begin
with. A `script-src` stops a script that got into a page from running, and is worth adding
once the rest works: allow `'self'`, and the theme's inline script by its hash
([fast-apps.md](fast-apps.md)). Try it first as `Content-Security-Policy-Report-Only`, which only
reports what it would block. Files people upload go on a host of their own, with the headers
`headersFor` (`@parasolui/uploads`) gives, so one that opens as a page can't act as your app.

## 5. Compression

Cloudflare compresses text (HTML, JS, CSS, JSON, plain text) on its way out: brotli for browsers
that accept it, gzip for the rest. Pictures, video and fonts are already compressed and go as they
are. Nothing in the config turns this on. The edge compresses on the fly, at a lower brotli level
than a build step would: the bench's main script is 1,440 KB, and 454 KB as the edge sends it. Check
it with a request, not by reading the config:

```bash
curl -sI -H 'Accept-Encoding: br, gzip' https://parasolui.thomasjfrank.com/demo/ | grep -i -e content-encoding -e cache-control
```

`node apps/bench/deploy/check.mjs` makes these requests for the whole site, data host included. It
asks for every script and stylesheet the app's page and the root page can load, the ones they load
later too, and for a made-up file in each hashed folder. It tries again for up to a minute while a
deploy spreads, then fails and names each file or rule that's wrong.

## 6. Data and media on R2

Large data goes in an R2 bucket on its own host (`data.<host>`), not in the static assets: it
doesn't count against the asset limits, a deploy never re-sends it, and its caching is its own.

- **Versions, uploaded once.** Each dataset version goes in a folder of its own (`bench-v3/`) and
  never changes after it's uploaded. A change is a new version and a change to `site.json`. That
  is what lets every file in it be cached for good, though its names have no hash. Only
  `manifest.json` and `index.json`, which name the rest, revalidate.
- **A manifest.** The version's `manifest.json` lists every file with its size and SHA-256. The
  upload script checks every file against it before it sends anything, skips a file the data host
  already has with the same bytes (its ETag is the file's MD5), refuses to overwrite one that
  differs, sends the manifest last, and checks every file it sent on the data host.
- **CORS.** The app fetches from another host, so the bucket allows the app's origin to `GET` and
  `HEAD` (and send `Range`, for video). Pictures in `<img>` don't need it; `fetch` does.

For the bench, once (`setup.mjs` makes the bucket, sets its CORS rules, replacing any it had, and
connects the data host, which makes the bucket public there; Wrangler asks before it connects the
domain). If the bucket already exists, `setup.mjs` stops and shows its CORS rules and domains, so a
typo can't publish a private bucket; run it again with `--existing` if it is the one you mean:

```bash
cd apps/bench/deploy
npm ci --ignore-scripts
CLOUDFLARE_ZONE_ID=<the zone's id> node setup.mjs     # the id is on the zone's Overview page
node upload-data.mjs <dataset folder> --dry-run       # checks every file, shows what it would send
node upload-data.mjs <dataset folder>
```

Each run of `upload-data.mjs` sends only what's missing, so an interrupted upload is finished by
running it again. It sends 3 files at a time (`--jobs` changes that): with 8, Cloudflare's API
refused more after about 3,000 files. A file refused with a 429 or a server error is tried again
after longer and longer waits, for 5 to 10 minutes, and never sooner than a `Retry-After` it's
shown. When it gives up, it prints the command to go on with. Its "already there" checks read
through the data host, so before it sends anything it checks that the data host is connected to the
bucket it writes to, and stops if not. Run one upload at a time.

By default Cloudflare's edge doesn't cache `.json` and `.txt` files; the browser still does, by
their `Cache-Control`. To cache them at the edge as well, add a Cache Rule for the data host in the
zone's Caching settings.

## 7. Deploy from CI, with approval

`.github/workflows/deploy-bench.yml` runs on a push to `main` that changes the app or the packages,
and on demand, on `main` only. A `build` job with no secrets runs the tests, builds the site and
passes the site's files on as an artifact. A `deploy` job then installs only the deploy folder's
lockfile (Wrangler, no install scripts), audits it, writes the Wrangler config from its own checkout
(`config.mjs`), deploys the built site and runs `check.mjs`, so the token never shares a job with the
rest of the toolchain. The config isn't in the artifact on purpose: Wrangler runs the commands a
config names, with the token in reach. The Worker's script comes from the checkout too, so nothing
from the build runs as code in the deploy. Neither job uploads data. The deploy job runs
in a GitHub environment that waits for a maintainer's approval and holds the secrets, so a workflow
on any other branch can't read them.

Set it up once:

1. **An API token that can only deploy the Worker.** In the Cloudflare dashboard: My Profile, API
   Tokens, Create Token, "Create Custom Token". Give it two permissions: Account · Workers Scripts
   · Edit, and Zone · Workers Routes · Edit. Under Account Resources pick the account; under Zone
   Resources, "Specific zone" and only the zone the host is in. Don't use the "Edit Cloudflare
   Workers" template: it also lets the token edit R2, KV and Pages across the account, and CI never
   touches them, so a leaked token could change or delete the data. Copy the token when it's shown.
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

5. **Turn it on.** Only once the environment, its reviewers and its secrets exist, set the repo
   variable that lets the deploy job run: `gh variable set BENCH_DEPLOY_READY --body true --repo
   <owner>/<repo>`. Until then the workflow builds and skips the deploy. This order matters: a job
   that names an environment that doesn't exist makes it, with no reviewers and no branch rule.

The deploy folder's `package.json` overrides two of Wrangler's dependencies to versions without
known advisories; the workflow's header says when each can go. The deploy job runs
`npm audit --audit-level=high` on that lockfile and stops if one comes back.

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

## What to change for your app

The deploy folder is written for the bench. To use it for another app:

- **`site.json`:** the Worker's name, the host, the base path, the repo link, and the bucket, data
  host and dataset folder (or drop `data` if the app has none).
- **`build.mjs`:** it builds the folder above it (`APP`) and passes the base and data address in
  `BENCH_BASE` and `BENCH_DATA_URL`. Point `APP` at your app and use the variables your app's Vite
  config reads (step 1).
- **The root:** `buildRoot()` builds Parasol's landing page (`apps/site`) at the host's root, with
  the 404 page from `root/`, `robots.txt`, `sitemap.xml` and `llms.txt` (where agents find the docs). Build your own page there, or drop it
  if the app lives at `/`.
- **`apps/bench/deploy/worker/missing.mjs`:** no change, as long as the site's root has a `404.html`. Without one, a
  missing address answers with plain text. It also keeps every 404 out of search with
  `X-Robots-Tag: noindex`.
- **`upload-data.mjs` and `check.mjs`:** they know the bench's data layout, a `manifest.json` that
  lists each file with its path, size and SHA-256, plus `index.json` and the media list the
  manifest names. Change `datasetFiles()` and `ENTRY_FILES` (in `site.mjs`) to your layout, and the
  data checks in `check.mjs` to a file your app really fetches.
- **The workflow:** copy `deploy-bench.yml`, and change its paths, its environment's name and its
  readiness variable.
