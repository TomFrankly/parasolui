# Site

Parasol UI's landing page: what the kit is, with working demo apps in the hero. The page's text and layout are plain HTML and CSS (`index.html`, `src/page/page.css`); the demos load after the first paint (`src/main.ts`).

- Run it: `npm run dev -w site`, then open the address Vite prints.
- Links: the demo, repository and docs addresses are in `site.config.mjs`, or set for one build with `SITE_DEMO_URL`, `SITE_REPO_URL` and `SITE_DOCS_URL`.
- Demos: each is a folder in `src/demos` with an `App.svelte`, listed in `src/demos/registry.ts`; the first one is the hero's.
- Still pictures: until the first demo has loaded, the frame shows a picture of it from `public/hero`, and each demo card under it a thumbnail. After changing a demo or the frame's size, retake them with `npm run stills -w site` (needs ImageMagick), then check the sizes it prints.
- Font: the page's text is Nebula Sans (Book and Semibold, `src/page/fonts`, SIL Open Font License, `OFL.txt` beside the files). The demos use the kit's font.
- First-load budgets: `apps/catalog/tests/site-load.spec.ts` checks the page on a slow network and CPU, with its budgets in `apps/catalog/tests/perf/budgets.ts`.
