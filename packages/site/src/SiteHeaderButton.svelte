<!--
  An icon button in the site header's look, with its name as a kit tooltip: the header's own
  GitHub and Menu, and a button an app puts in the header (Theme, Search). A menu's trigger
  spreads its props on it: `<ThemeMenu>{#snippet trigger(props)}<SiteHeaderButton {...props} icon="theme" label="Theme" />{/snippet}</ThemeMenu>`.
  With `href` it is a link (GitHub).
-->
<script lang="ts">
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import SiteIcon from './SiteIcon.svelte'
	import type { SiteIconName } from './icons'

	type Props = {
		/** The glyph. */
		icon: SiteIconName
		/** Its name: the accessible name, and the tooltip. */
		label: string
		/** The tooltip, when it should say less than the accessible name ("GitHub" for "Parasol UI on GitHub"). */
		tip?: string
		/** A link's address: with one it's a link, without one a button. */
		href?: string
		/** The link or button element. Bindable. */
		ref?: HTMLElement | null
		/** Classes added to the link or button. */
		class?: string
	} & Omit<HTMLButtonAttributes & HTMLAnchorAttributes, 'href' | 'class'>

	let { icon, label, tip, href, ref = $bindable(null), class: klass = '', ...rest }: Props = $props()
</script>

{#if href}
	<!-- link-ok: the app's own address for this place (the repo), from its config -->
	<a bind:this={ref} {...rest as HTMLAnchorAttributes} class="parasol-site-icon {klass}" {href} aria-label={label} {@attach shellTooltip(tip ?? label)}><SiteIcon name={icon} /></a>
{:else}
	<!-- button-ok: the header draws from its prerendered HTML before the kit's stylesheet is on the landing page, so its buttons carry their own look -->
	<button bind:this={ref} type="button" {...rest as HTMLButtonAttributes} class="parasol-site-icon {klass}" aria-label={label} {@attach shellTooltip(tip ?? label)}><SiteIcon name={icon} /></button>
{/if}

<style>
	/* The header's icon buttons: 32px, an 18px glyph; a finger's 44px where the pointer is one. */
	.parasol-site-icon {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: var(--radius-md, 0.375rem);
		background: none;
		color: var(--foreground-strong);
		font: inherit;
		text-decoration: none;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		touch-action: manipulation;
	}
	@media (hover: hover) {
		.parasol-site-icon:hover {
			background: var(--parasol-tone-hover, color-mix(in srgb, currentColor 8%, transparent));
		}
	}
	.parasol-site-icon :global(.parasol-site-glyph) {
		display: block;
		width: 1.125rem;
		height: 1.125rem;
	}
	@media (pointer: coarse) {
		.parasol-site-icon {
			width: 2.75rem;
			height: 2.75rem;
		}
	}
</style>
