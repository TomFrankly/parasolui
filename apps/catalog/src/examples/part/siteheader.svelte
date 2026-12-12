<!-- SiteHeader: the landing page's and docs' shared header, with its Human / Agent switch (AudienceSwitch), a search button and a Theme button. Narrow the frame below 720px for the Menu button and its full-screen menu. -->
<script lang="ts">
	import { AudienceSwitch, SiteHeader, SiteHeaderButton, type Audience } from '@parasolui/site'
	// The site's app icon: the landing page's own copy.
	import logo from '../../../../site/public/favicon.svg?url'

	const links = [
		{ label: 'Demo', href: '#demo' },
		{ label: 'Docs', href: '#docs', current: true },
	]
	const sections = [
		{ label: 'Data views', href: '#data-views' },
		{ label: 'Themes', href: '#themes' },
	]
	let searches = $state(0)
	let who = $state<Audience>('human')
</script>

<div class="flex flex-col gap-3">
	<div class="rounded-md border border-border bg-background">
		<SiteHeader home="#home" {logo} {links} {sections} repo="https://github.com/TomFrankly/parasolui" menuId="example-site-menu">
			{#snippet extra(place)}<AudienceSwitch {place} bind:value={who} />{/snippet}
			{#snippet search()}
				<SiteHeaderButton icon="search" label="Search docs" tip="Search" onclick={() => searches++} />
			{/snippet}
			{#snippet theme()}
				<SiteHeaderButton icon="theme" label="Theme" />
			{/snippet}
		</SiteHeader>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Docs is the current page. Showing the page for: {who === 'agent' ? 'Agent' : 'Human'}. Search pressed {searches} times. Below 720px the links, the switch and GitHub move into the Menu button's menu.</p>
</div>
