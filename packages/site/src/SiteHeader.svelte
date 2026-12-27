<!--
  Parasol UI's site header, shared by the landing page and the docs so the two read as one site.
  One 56px row (`--parasol-site-header-h`): the wordmark on the left; on the right the site's links, the app's `extra` (the
  landing page's Human / Agent switch), its `search` and `theme` buttons, and GitHub. Narrower
  than a phone's width (the kit's 720px breakpoint) the links, `extra` and GitHub move into a
  full-screen menu (SiteMenu.svelte) behind a Menu button, where the page's `sections` are listed
  under "On this page" and `extra` is pinned at the bottom.

  It draws from server-rendered HTML with no script and no kit stylesheet (the landing page
  prerenders it), so its look is its own CSS on the kit's color tokens. The app draws the row's
  background, its line and where it sticks; `--parasol-site-gutter` sets its side
  padding, `--parasol-site-width` caps its width, and `--parasol-site-wordmark-font` names a face
  the page already has for the wordmark (Nebula Sans Bold), else the copy here is used.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import SiteHeaderButton from './SiteHeaderButton.svelte'
	import SiteIcon from './SiteIcon.svelte'
	import SiteMenu from './SiteMenu.svelte'
	import type { SiteLink } from './types'

	type Props = {
		/** Where the wordmark goes: the site's home page. */
		home: string
		/** The app icon's address (the site's favicon.svg). */
		logo: string
		/** The site's name, beside its logo. Default: 'Parasol UI'. */
		name?: string
		/** The site's places, in order. The one you're on has `current`. */
		links: SiteLink[]
		/** The repo's address: GitHub, last in the row and in the menu. */
		repo?: string
		/** The page's sections (`#id` links), listed in the phone menu under "On this page". */
		sections?: SiteLink[]
		/** After the links in the row, and pinned at the foot of the phone menu: `place` says which. */
		extra?: Snippet<['header' | 'menu']>
		/** A search button or field, before Theme. Shown at every width. */
		search?: Snippet
		/** The Theme button (a SiteHeaderButton as a theme menu's trigger). Shown at every width. */
		theme?: Snippet
		/** Whether the phone menu is open. */
		menuOpen?: boolean
		/** The phone menu's id. */
		menuId?: string
		/** Once the phone menu has closed and its history entry is gone: write again any change the page made to its address meanwhile (SiteMenu's `onleave`). */
		onmenuleave?: () => void
		/** Classes added to the header. */
		class?: string
	}

	let { home, logo, name = 'Parasol UI', links, repo, sections = [], extra, search, theme, menuOpen = $bindable(false), menuId = 'site-menu', onmenuleave, class: klass = '' }: Props = $props()

	let menuButton = $state<HTMLElement | null>(null)
	const menuLinks = $derived(repo ? [...links, { label: 'GitHub', href: repo, newTab: true }] : links)
</script>

{#snippet mark()}
	<!-- link-ok: the site's home, from the app's config -->
	<a class="parasol-site-mark" href={home}>
		<!-- img-ok: the site's app icon, a small local SVG with no loading or failed state to show -->
		<img src={logo} width="24" height="24" alt="" />
		<span>{name}</span>
	</a>
{/snippet}

{#snippet menuFoot()}
	{@render extra?.('menu')}
{/snippet}

<header class="parasol-site-header {klass}">
	{@render mark()}
	<nav class="parasol-site-links" aria-label="Site">
		{#each links as link (link.href)}
			<!-- link-ok: the site's own places, from the app's config -->
			{#if link.newTab}
				<a class="parasol-site-link" href={link.href} aria-current={link.current ? 'page' : undefined} target="_blank" rel="noopener">{link.label}<SiteIcon name="external" /></a>
			{:else}
				<a class="parasol-site-link" href={link.href} aria-current={link.current ? 'page' : undefined}>{link.label}</a>
			{/if}
		{/each}
	</nav>
	{#if extra}<div class="parasol-site-extra">{@render extra('header')}</div>{/if}
	{@render search?.()}
	{@render theme?.()}
	{#if repo}<SiteHeaderButton class="parasol-site-wide" icon="github" href={repo} target="_blank" rel="noopener" label="{name} on GitHub" tip="GitHub" />{/if}
	<SiteHeaderButton
		bind:ref={menuButton}
		class="parasol-site-phone"
		icon="menu"
		label="Menu"
		aria-haspopup="dialog"
		aria-controls={menuId}
		aria-expanded={menuOpen}
		onclick={() => (menuOpen = true)}
	/>
</header>
<SiteMenu bind:open={menuOpen} id={menuId} {mark} links={menuLinks} {sections} foot={extra ? menuFoot : undefined} onclose={() => menuButton?.focus({ preventScroll: true })} onleave={onmenuleave} />

<style>
	/* The wordmark's face (Nebula Sans Bold, OFL: fonts/OFL.txt), fetched only where it's drawn with it. */
	@font-face {
		font-family: 'Parasol Wordmark';
		font-style: normal;
		font-weight: 700;
		font-display: optional;
		src: url('./fonts/NebulaSans-Bold.woff2') format('woff2');
	}
	.parasol-site-header {
		display: flex;
		box-sizing: border-box;
		align-items: center;
		gap: 0.25rem;
		width: 100%;
		max-width: var(--parasol-site-width, none);
		height: var(--parasol-site-header-h, 3.5rem);
		margin-inline: auto;
		padding-inline: var(--parasol-site-gutter, 1.25rem);
		font-size: 0.8125rem;
		line-height: 1.25rem;
	}
	/* The wordmark: the app icon at 24, then "Parasol UI" in Nebula Sans Bold, -1% tracking. */
	.parasol-site-mark {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		align-self: stretch;
		gap: 0.5rem;
		margin-inline-end: auto;
		color: var(--foreground-strong);
		font-family: var(--parasol-site-wordmark-font, 'Parasol Wordmark'), var(--parasol-font-theme, system-ui), sans-serif;
		font-size: 0.9375rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		white-space: nowrap;
		text-decoration: none;
		font-synthesis-weight: none;
	}
	.parasol-site-mark img {
		display: block;
		width: 1.5rem;
		height: 1.5rem;
	}
	.parasol-site-links {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.parasol-site-link {
		display: inline-flex;
		align-items: center;
		height: 2rem;
		padding-inline: 0.625rem;
		border-radius: var(--radius-md, 0.375rem);
		color: var(--muted-foreground);
		font-weight: 600;
		white-space: nowrap;
		text-decoration: none;
	}
	@media (hover: hover) {
		.parasol-site-link:hover:not([aria-current]) {
			background: var(--parasol-tone-hover, color-mix(in srgb, currentColor 8%, transparent));
			color: var(--foreground);
		}
	}
	/* A link that opens a new tab: the glyph after its name, a step smaller and softer. */
	.parasol-site-link :global(.parasol-site-glyph) {
		width: 0.875rem;
		height: 0.875rem;
		margin-inline-start: 0.3125rem;
		opacity: 0.7;
	}
	.parasol-site-link[aria-current] {
		color: var(--foreground-strong);
	}
	.parasol-site-extra {
		display: flex;
		align-items: center;
		margin-inline: 0.25rem;
	}
	/* The row's last button (GitHub, or Menu on a phone) sits at the gutter by its glyph, not its box. */
	.parasol-site-header > :global(:is(.parasol-site-wide, .parasol-site-phone)) {
		margin-inline-end: var(--parasol-site-icon-pull, -0.4375rem);
	}
	@media (pointer: coarse) {
		.parasol-site-header {
			--parasol-site-icon-pull: -0.8125rem;
		}
		.parasol-site-link {
			height: 2.75rem;
		}
	}
	/* A phone's header: the wordmark, the app's search and theme, and Menu. With scripts off the
	   menu can't open, so the links stay in the row and scroll sideways if they don't fit. */
	@media (max-width: 719.98px) and (scripting: none) {
		.parasol-site-header > :global(.parasol-site-phone) {
			display: none;
		}
		.parasol-site-links {
			min-width: 0;
			overflow-x: auto;
			overscroll-behavior-x: none;
			scrollbar-width: none;
		}
		.parasol-site-link {
			flex-shrink: 0;
			white-space: nowrap;
		}
	}
	@media (max-width: 719.98px) and (scripting: enabled) {
		.parasol-site-links,
		.parasol-site-extra,
		.parasol-site-header > :global(.parasol-site-wide) {
			display: none;
		}
	}
	@media (min-width: 720px) {
		.parasol-site-header > :global(.parasol-site-phone) {
			display: none;
		}
	}
</style>
