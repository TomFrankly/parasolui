<!--
  The landing page's header: the site's one header (@parasolui/site), the docs' too, with the
  page's own pieces in it. The build draws it into index.html (vite.config.ts, `siteHeader`), so it
  shows with scripts off, and main.ts hydrates it. The Human / Agent switch (the docs' too) is in
  the row and pinned at the foot of the phone menu; page/audience.ts says what a pick does. Theme is a plain
  button until the kit is here (main.ts starts it on a click), then the kit's picker (ThemeButton.svelte).
-->
<script module lang="ts">
	/** The site's addresses, from site.config.mjs: the prerender's and the hydration's props alike. */
	export type SiteTopProps = { demo: string; docs: string; repo: string }
</script>

<script lang="ts">
	import { AudienceSwitch, SiteHeader, SiteHeaderButton } from '@parasolui/site'
	import { top } from './top.svelte'

	// `docs` is kept for when the docs are public: then add `{ label: 'Docs', href: docs }` back after Demo, and the
	// command bar's Search docs and Open docs come back with it (site-actions.ts reads this link).
	let { demo, repo }: SiteTopProps = $props()

	// No Docs link while the docs aren't public yet.
	const links = $derived([{ label: 'Demo', href: demo, newTab: true }])
	const sections = [
		{ label: 'Data views', href: '#data-views' },
		{ label: 'Block editor', href: '#editor' },
		{ label: 'Desktop layouts', href: '#shell' },
		{ label: 'Command bar', href: '#command' },
		{ label: 'Themes', href: '#themes' },
		{ label: 'Get started', href: '#start' },
	]
</script>

<SiteHeader home="./" logo="./favicon.svg" {links} {repo} {sections} class="lp-nav" onmenuleave={() => top.keepAddress?.()}>
	{#snippet extra(place)}
		<!-- Who the page is for: Human shows the page, Agent a prompt to paste into a coding agent (page/audience.ts). -->
		<AudienceSwitch {place} bind:value={top.who} onchange={(who) => top.choose?.(who)} />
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
