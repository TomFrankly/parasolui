<!--
  One entry's example alone, at `#/solo/<entry id>` (`?theme=<id>` pins a theme without
  remembering it; `?width=<px>` holds the example to that width, as the docs column does). Only the kit's shell is around it, so what a test finds on the page (axe,
  console errors, listeners left behind) belongs to the example, not to the catalog.
-->
<script lang="ts">
	import { themes, type Theme } from '@parasolui/tokens/themes'
	import { DesktopShell } from '@parasolui/ui/desktop'
	import { MarkupMode } from '@parasolui/markup'
	import { Toaster } from '@parasolui/ui/toast'
	import { byId } from './catalog'
	import ThemePreview from './example/ThemePreview.svelte'
	import { exampleOf, hasExampleFile } from './examples'
	import { theme } from './theme.svelte'
	import { toaster } from './toaster'
	import { installUndoRouter } from '@parasolui/ui/undo'

	function read() {
		const m = /^#\/solo\/([^?]+)(?:\?(.*))?$/.exec(location.hash)
		const params = new URLSearchParams(m?.[2] ?? '')
		const t = params.get('theme')
		const width = Number(params.get('width')) || null
		return { id: m ? decodeURIComponent(m[1]) : '', theme: t && (themes as readonly string[]).includes(t) ? (t as Theme) : null, width }
	}

	let address = $state(read())
	const entry = $derived(byId.get(address.id))
	const has = $derived(hasExampleFile(address.id))
	/** Loaded when first shown: until then the page stays empty (never "has no example") and has no data-entry. */
	const Example = $derived(exampleOf(address.id))

	$effect(() => {
		theme.pinned = address.theme
		theme.apply()
	})
	$effect(() => {
		document.title = `${entry?.name ?? address.id} · Parasol UI`
	})

	// ⌘Z with focus outside any field (the sidebar, the theme menu) undoes the last thing changed:
	// the page being edited, a toast's Undo.
	$effect(() => installUndoRouter())
</script>

<svelte:window onhashchange={() => (address = read())} />
<MarkupMode app="Parasol UI catalog" storageKey="parasol-catalog:markup" />

<DesktopShell fill="window">
	<!-- data-entry names the entry once it's drawn, not while its example loads, so a test that waits for it finds the example, not an empty page. -->
	<main
		class="solo"
		data-testid="solo"
		data-entry={has && !Example ? undefined : address.id}
		style:max-width={address.width ? `calc(${address.width}px + 2 * var(--parasol-space-6))` : undefined}
	>
		{#if has}
			{#if Example}
				{#key address.id}
					<svelte:boundary>
						<Example />
						{#snippet failed(error)}
							<p class="none" data-testid="solo-error">This example stopped with an error: {error instanceof Error ? error.message : String(error)}</p>
						{/snippet}
					</svelte:boundary>
				{/key}
			{/if}
		{:else if entry?.kind === 'theme' && entry.theme}
			<ThemePreview theme={entry.theme} />
		{:else}
			<p class="none" data-testid="solo-missing">{entry ? `${entry.name} has no example.` : `No entry called ${address.id}.`}</p>
		{/if}
	</main>

	{#snippet overlay()}
		<Toaster {toaster} undoKey />
	{/snippet}
</DesktopShell>

<style>
	.solo {
		flex: 1;
		box-sizing: border-box;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: none;
		padding: var(--parasol-space-6);
	}
	.none {
		margin: 0;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
