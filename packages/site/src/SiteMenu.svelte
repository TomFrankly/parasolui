<!--
  The site header's phone menu: the whole screen, as a modal <dialog>, so the page behind is inert
  and Escape closes it. Its top row is the header's own (the wordmark and Close), the site's places
  are big rows, the page's sections follow under "On this page", and the app's `foot` is pinned at
  the bottom. Opening it adds a history entry, so a phone's Back gesture closes it rather than
  leaving the page. A link in it closes it first and then goes on (a section link scrolls once the
  menu is shut, and a link the app's router draws in place still does), and a window that grows
  past a phone's width closes it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { below, BREAKPOINTS } from '@parasolui/tokens/viewport'
	import SiteHeaderButton from './SiteHeaderButton.svelte'
	import SiteIcon from './SiteIcon.svelte'
	import type { SiteLink } from './types'

	let {
		open = $bindable(false),
		id,
		mark,
		links,
		sections,
		foot,
		onclose,
		onleave,
	}: {
		open?: boolean
		id: string
		mark: Snippet
		links: SiteLink[]
		sections: SiteLink[]
		foot?: Snippet
		/** After it has shut (focus goes back to the Menu button). */
		onclose?: () => void
		/**
		 * Once its history entry is gone, whether it closed itself or Back closed it. A change the
		 * page made to its address while the menu was open (a pick in the foot) was made on the menu's
		 * entry, which is gone: write it again here.
		 */
		onleave?: () => void
	} = $props()

	let dialog = $state<HTMLDialogElement | null>(null)
	/** Whether opening added a history entry that closing should use up. */
	let entry = false
	/** What to do once the menu has shut and its history entry is gone. */
	let then: (() => void) | null = null
	/** A link's click that the menu has already handled, sent on to the page (its router, or the browser). */
	let passing = false

	$effect(() => {
		if (!dialog) return
		if (open && !dialog.open) {
			dialog.showModal()
			history.pushState(history.state, '')
			entry = true
		} else if (!open && dialog.open) {
			dialog.close()
			const after = then
			then = null
			if (!entry) {
				onleave?.()
				return after?.()
			}
			entry = false
			addEventListener(
				'popstate',
				() => {
					onleave?.()
					// After the browser has put back what it keeps with the entry, or that undoes a scroll.
					if (after) requestAnimationFrame(() => requestAnimationFrame(after))
				},
				{ once: true },
			)
			history.back()
		}
	})

	$effect(() => {
		const back = () => {
			if (!entry) return
			entry = false
			open = false
		}
		const narrow = matchMedia(below(BREAKPOINTS.phone))
		const grew = () => !narrow.matches && (open = false)
		addEventListener('popstate', back)
		narrow.addEventListener('change', grew)
		return () => {
			removeEventListener('popstate', back)
			narrow.removeEventListener('change', grew)
		}
	})

	function onclick(e: MouseEvent) {
		if (passing) return
		const link = (e.target as Element).closest<HTMLAnchorElement>('a[href]')
		if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
		e.preventDefault()
		const hash = link.getAttribute('href')!.startsWith('#') ? link.hash : ''
		then = hash
			? () => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
			: () => {
					passing = true
					link.click()
					passing = false
				}
		open = false
	}
</script>

<!-- Escape: the dialog closes itself; `open` follows, and the history entry goes too. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (the clicks it handles are its links', which keys reach as clicks) -->
<dialog
	bind:this={dialog}
	class="parasol-site-menu"
	{id}
	aria-label="Menu"
	oncancel={(e) => {
		e.preventDefault()
		open = false
	}}
	onclose={() => onclose?.()}
	{onclick}
>
	<div class="parasol-site-menu-top">
		{@render mark()}
		<SiteHeaderButton icon="close" label="Close menu" tip="Close" class="parasol-site-menu-close" onclick={() => (open = false)} />
	</div>
	<div class="parasol-site-menu-body">
		<nav class="parasol-site-menu-nav" aria-label="Site">
			{#each links as link (link.href)}
				<!-- link-ok: the app's own places, from its config -->
				<a href={link.href} aria-current={link.current ? 'page' : undefined} target={link.newTab ? '_blank' : undefined} rel={link.newTab ? 'noopener' : undefined}
					>{link.label}<SiteIcon name={link.newTab ? 'external' : 'chevron'} /></a
				>
			{/each}
		</nav>
		{#if sections.length}
			<nav class="parasol-site-menu-sections" aria-labelledby="{id}-sections">
				<p class="parasol-site-menu-h" id="{id}-sections">On this page</p>
				{#each sections as section (section.href)}
					<!-- link-ok: a section of this page -->
					<a href={section.href}>{section.label}</a>
				{/each}
			</nav>
		{/if}
	</div>
	{#if foot}
		<div class="parasol-site-menu-foot">{@render foot()}</div>
	{/if}
</dialog>

<style>
	.parasol-site-menu {
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		width: 100%;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--background);
		color: var(--foreground-strong);
		overscroll-behavior: none;
	}
	.parasol-site-menu[open] {
		display: flex;
		flex-direction: column;
	}
	.parasol-site-menu::backdrop {
		background: var(--background);
	}
	/* The header's own row: the same height, gutter and wordmark, Close where Menu was. */
	.parasol-site-menu-top {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: space-between;
		height: var(--parasol-site-header-h, 3.5rem);
		padding-inline: var(--parasol-site-gutter, 1.25rem);
		border-bottom: 1px solid var(--parasol-edge-hair);
	}
	/* Close sits where Menu was, at the gutter by its glyph. */
	.parasol-site-menu-top > :global(.parasol-site-menu-close) {
		margin-inline-end: -0.4375rem;
	}
	@media (pointer: coarse) {
		.parasol-site-menu-top > :global(.parasol-site-menu-close) {
			margin-inline-end: -0.8125rem;
		}
	}
	.parasol-site-menu-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: none;
		padding: 0.5rem var(--parasol-site-gutter, 1.25rem) 1.5rem;
	}
	nav a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--parasol-edge-hair);
		color: var(--foreground-strong);
		text-decoration: none;
	}
	nav a:last-child {
		border-bottom: 0;
	}
	.parasol-site-menu-nav a {
		min-height: 3.5rem;
		font-size: 1.1875rem;
		font-weight: 600;
		line-height: 1.5rem;
	}
	.parasol-site-menu-nav a[aria-current] {
		color: var(--primary-text, var(--foreground-strong));
	}
	.parasol-site-menu-nav :global(.parasol-site-glyph) {
		width: 1.25rem;
		height: 1.25rem;
		color: var(--muted-foreground);
	}
	.parasol-site-menu-h {
		margin: 1.75rem 0 0.25rem;
		font-size: 0.8125rem;
		line-height: 1.125rem;
		color: var(--muted-foreground);
	}
	/* A section is a lighter row: the page's own places, under the site's. */
	.parasol-site-menu-sections a {
		min-height: 3rem;
		font-size: 1.0625rem;
		line-height: 1.5rem;
	}
	.parasol-site-menu-foot {
		/* bar-ok: the full-screen menu's foot sits beside no pane; its padding takes the phone's home-bar inset. */
		display: flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.75rem var(--parasol-site-gutter, 1.25rem) calc(0.75rem + env(safe-area-inset-bottom, 0px));
		border-top: 1px solid var(--parasol-edge-hair);
		color: var(--muted-foreground);
	}
</style>
