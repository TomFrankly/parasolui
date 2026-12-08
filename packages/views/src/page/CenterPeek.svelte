<!--
  The open row's page in a dialog over the view: Open pages in → Center peek (Notion's). The kit
  Dialog, the window's height less 100px above and below, at least 50px from the sides; a click
  outside it or Esc closes it (it has no close button), the page's own expand button
  takes it full page. It keeps drawing its last row while it eases shut, as the side pane does.
  `children` draws the page for a row (ItemPage with `as="center"`, or the app's own page).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Dialog from '@parasolui/ui/dialog'
	import type { ViewModel } from '../view-model.svelte'
	import { innerEscape } from '../parts/inner-escape'

	let {
		vm,
		open,
		pageKey,
		children,
	}: {
		vm: ViewModel
		/** Whether the open row shows here (not stacked on a phone, say). */
		open: boolean
		/** ViewHost's mark for the page an opening row grows into (`data-dv-page`, open-morph). */
		pageKey?: string
		children: Snippet<[string]>
	} = $props()
	/** An Escape the page took (a picker, a property) doesn't also close the peek. */
	const esc = innerEscape()

	let shown = $state<string | null>(null)
	$effect(() => {
		if (open && vm.opened) shown = vm.opened
	})
</script>

<Dialog.Root {open} onOpenChange={(o) => !o && vm.close()}>
	<Dialog.Content onEscapeKeydown={esc.onEscapeKeydown} look="surface" size="lg" growCard={false} showCloseButton={false} class="dv-center-peek" data-dv-page={pageKey} aria-label={shown ? vm.title(shown) || 'Untitled' : 'Page'} data-testid="center-peek">
		<!-- The page inside hears an Escape first; this box tells the dialog whether it took one (parts/inner-escape). -->
		<div style="display: contents" {@attach esc.attach}>
			{#if shown}{#key shown}{@render children(shown)}{/key}{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>

<style>
	/* The page lays itself out (its own header and scroll), edge to edge. */
	:global([data-slot='dialog-content'].dv-center-peek) {
		gap: 0;
		padding: 0;
		overflow: hidden;
	}
	:global([data-slot='dialog-layout'][data-parasol-surface]:has(> .dv-center-peek)) {
		padding: 100px 50px;
	}
	:global([data-slot='dialog-content'][data-parasol-surface][data-size='lg'].dv-center-peek) {
		max-width: min(100%, 64rem);
		max-height: 100%;
	}
</style>
