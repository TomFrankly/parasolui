<!--
  A phone's menu, the same as the landing page's (apps/site's `#site-menu`, page/menu.ts): the
  header's Menu button opens it over the whole screen as a modal <dialog>, so the page behind is
  inert. The top row is the header's own (the mark and Close), the site's links are big rows, and
  the docs' pages follow under their sections. Escape and the phone's Back gesture close it (it
  adds a history entry, as the landing page's does), and so does following a link.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'

	let {
		open = $bindable(false),
		homeUrl,
		brand,
		links,
		children,
	}: {
		open?: boolean
		homeUrl: string
		/** The mark and name, as the header draws them. */
		brand: Snippet
		/** The site's places, as big rows: [name, address, current]. */
		links: [string, string, boolean?][]
		/** What follows the site's links (the docs' pages). */
		children?: Snippet
	} = $props()

	let dialog = $state<HTMLDialogElement | null>(null)
	/** Whether opening added a history entry that closing should use up. */
	let entry = false

	$effect(() => {
		if (!dialog) return
		if (open && !dialog.open) {
			dialog.showModal()
			history.pushState(history.state, '')
			entry = true
		} else if (!open && dialog.open) {
			dialog.close()
			if (entry) {
				entry = false
				history.back()
			}
		}
	})

	$effect(() => {
		const back = () => {
			if (!entry) return
			entry = false
			open = false
		}
		addEventListener('popstate', back)
		return () => removeEventListener('popstate', back)
	})
</script>

<!-- Escape: the dialog closes itself; `open` follows, and the history entry goes too. -->
<dialog
	bind:this={dialog}
	class="docs-menu"
	id="docs-menu"
	aria-label="Menu"
	oncancel={(e) => {
		e.preventDefault()
		open = false
	}}
	onclick={(e) => {
		// A link closes it; the page it goes to loads after.
		if ((e.target as Element).closest('a[href]')) open = false
	}}
>
	<div class="docs-menu-top">
		<!-- link-ok: the site's home, from the build's config (virtual:docs) -->
		<a class="docs-brand" href={homeUrl}>{@render brand()}</a>
		<!-- button-ok: the landing page's own Close, so both menus are one to lift into the site package -->
		<button type="button" class="docs-menu-close" aria-label="Close menu" onclick={() => (open = false)}>
			<ParasolIcon name="lucide:x" />
		</button>
	</div>
	<div class="docs-menu-body">
		<nav class="docs-menu-site" aria-label="Site">
			{#each links as [name, href, current] (href)}
				<!-- link-ok: the site's own addresses, from the build's config (virtual:docs) -->
				<a {href} aria-current={current ? 'true' : undefined}>{name}<ParasolIcon name="lucide:chevron-right" /></a>
			{/each}
		</nav>
		{@render children?.()}
	</div>
</dialog>
