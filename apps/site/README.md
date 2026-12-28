# Site

Parasol UI's landing page: what the kit is, with working demo apps in the hero. The page's text and layout are plain HTML and CSS (`index.html`, `src/page/page.css`); the demos load after the first paint (`src/main.ts`).

- Run it: `npm run dev -w site`, then open the address Vite prints.
- Links: the bench, repository and docs addresses are in `site.config.mjs`, or set for one build with `SITE_DEMO_URL`, `SITE_REPO_URL` and `SITE_DOCS_URL`. Each hero demo's own page is `SITE_FULL_DEMO_URL` (default `./demos.html`) with `?demo=<id>`.
- The note after the hero is in `index.html`; its picture is `public/thomas@2x.webp` (224 × 280, shown at 168 × 210).
- Demos: each is a folder in `src/demos` with an `App.svelte`, listed in `src/demos/registry.ts`; the first one is the hero's.
- Still pictures: until the first demo has loaded, the frame shows a picture of it from `public/hero`, in the site's default theme (`src/theme-options.ts`, Warm Studio Dark); in another theme the frame shows the theme's background instead. After changing the first demo, the frame's size or the default theme, retake them with `npm run stills -w site` (needs ImageMagick), then check the sizes it prints. The demo cards under the frame are the demos' icons and names, drawn in the page's colors, so they need no pictures.
- Live sections: each section below the hero is a box in `index.html` (`.lp-media[data-section="<id>"]`, fixed size in `src/page/page.css`). `src/sections/<id>/Section.svelte` fills it; `src/sections/registry.ts` finds the folders and `src/sections/mount.ts` loads each one once its box comes within 600px of the window, after the hero's demo has started. A box with no section keeps its placeholder.
- Font: the page's text is Nebula Sans (Book, Semibold and Bold, `src/page/fonts`, SIL Open Font License, `OFL.txt` beside the files). The demos and live sections use it with its Medium as well, which the kit's labels, tabs and sidebar are set in; that file is fetched with the first demo.
- First-load budgets: `apps/catalog/tests/site-load.spec.ts` checks the page on a slow network and CPU, with its budgets in `apps/catalog/tests/perf/budgets.ts`.
