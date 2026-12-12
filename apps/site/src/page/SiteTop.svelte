<!--
  The landing page's header: the site's one header (@parasolui/site), the docs' too, with the
  page's own pieces in it. The build draws it into index.html (vite.config.ts, `siteHeader`), so it
  shows with scripts off, and main.ts hydrates it. The Human / Agent switch is plain markup that
  page/audience.ts drives, in the row and pinned at the foot of the phone menu. Theme is a plain
  button until the kit is here (main.ts starts it on a click), then the kit's picker (ThemeButton.svelte).
-->
<script module lang="ts">
	/** The site's addresses, from site.config.mjs: the prerender's and the hydration's props alike. */
	export type SiteTopProps = { demo: string; docs: string; catalog: string; repo: string }
</script>

<script lang="ts">
	import { SiteHeader, SiteHeaderButton } from '@parasolui/site'
	import { top } from './top.svelte'

	let { demo, docs, catalog, repo }: SiteTopProps = $props()

	const links = $derived([
		{ label: 'Demo', href: demo },
		{ label: 'Docs', href: docs },
		{ label: 'Catalog', href: catalog },
	])
	const sections = [
		{ label: 'Data views', href: '#data-views' },
		{ label: 'Block editor', href: '#editor' },
		{ label: 'Desktop layouts', href: '#shell' },
		{ label: 'Command bar', href: '#command' },
		{ label: 'Themes', href: '#themes' },
		{ label: 'Get started', href: '#start' },
	]
</script>

<SiteHeader home="./" logo="./favicon.svg" {links} {repo} {sections} class="lp-nav">
	{#snippet extra(place)}
		<!-- Who the page is for: Human shows the page, Agent a prompt to paste into a coding agent (page/audience.ts). Hidden with scripts off. -->
		{#if place === 'menu'}<span>Show the page for</span>{/if}
		<div class={['lp-for', place === 'menu' && 'lp-for-menu']} role="radiogroup" aria-label="Show the page for">
			<!-- button-ok: the switch's halves, drawn by the page's CSS before the kit is here (page.css) -->
			<button type="button" class="lp-for-opt parasol-focus-inset" role="radio" data-who="human" aria-checked="true">Human</button>
			<!-- button-ok: the switch's halves, drawn by the page's CSS before the kit is here (page.css) -->
			<button type="button" class="lp-for-opt parasol-focus-inset" role="radio" data-who="agent" aria-checked="false" tabindex="-1">Agent</button>
		</div>
	{/snippet}
	{#snippet theme()}
		{#if top.ThemeButton}
			<top.ThemeButton open={top.themeAsked} />
		{:else}
			<!-- Opens the kit's theme picker once it's here (main.ts); hidden with scripts off, where the Themes section can't switch either. -->
			<SiteHeaderButton icon="theme" label="Theme" id="theme-btn" class="lp-theme-btn" aria-haspopup="dialog" aria-expanded="false" />
		{/if}
	{/snippet}
</SiteHeader>
