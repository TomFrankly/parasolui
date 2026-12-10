<!--
  The open row's page in a dialog over the view: Open pages in → Center peek (Notion's). The kit
  Dialog, the window's height less 100px above and below, at least 50px from the sides; a click
  outside it or Esc closes it (it has no close button), the page's own expand button
  takes it full page. It opens and closes at once, with no animation, as a full page does.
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
		/** ViewHost's mark for its page surfaces (`data-dv-page`). */
		pageKey?: string
		children: Snippet<[string]>
	} = $props()
	/** An Escape the page took (a picker, a property) doesn't also close the peek. */
	const esc = innerEscape()
</script>

<!-- Mounted only while open, as the full page is: the dialog's own close waits a frame for its exit animation. -->
{#if open && vm.opened}{@const id = vm.opened}
	<Dialog.Root open onOpenChange={(o) => !o && vm.close()}>
		<Dialog.Content onEscapeKeydown={esc.onEscapeKeydown} returnFocus={() => vm.root} look="surface" size="lg" growCard={false} motionMs={0} showCloseButton={false} class="dv-center-peek" data-dv-page={pageKey} aria-label={vm.title(id) || 'Untitled'} data-testid="center-peek">
			<!-- The page inside hears an Escape first; this box tells the dialog whether it took one (parts/inner-escape). -->
			<div style="display: contents" {@attach esc.attach}>
				{#key id}{@render children(id)}{/key}
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}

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
