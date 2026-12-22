<!--
  @component
  The notice under a page that changed somewhere else while someone was typing in it: the blocks
  both sides changed, with the other side's words, and Keep both; or a saved copy this editor can't
  read, with Save mine instead. It stays in view at the bottom of the page until it's answered.
  PageEditor draws it.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { Button } from '@parasolui/ui/button'
	import { Notice } from '@parasolui/ui/notice'
	import { keepBoth, wordsOf, type Conflict } from './changed-elsewhere'

	let {
		view,
		conflicts = $bindable([]),
		stuck = false,
		onsave,
	}: {
		/** The page's editor. */
		view: EditorView
		/** The blocks both sides changed; answered, there are none. */
		conflicts?: Conflict[]
		/** The page that came in can't be read, and what was typed here isn't saved. */
		stuck?: boolean
		/** Save what's here over the page that can't be read. */
		onsave: () => void
	} = $props()

	function both() {
		keepBoth(view, conflicts)
		conflicts = []
		view.focus()
	}
</script>

<div class="sticky bottom-2 z-10 mt-2" data-testid="changed-elsewhere">
	{#if stuck}
		<Notice tone="error" icon="lucide:triangle-alert">
			This page was changed somewhere else and can't be read here, so what you typed isn't saved.
			{#snippet action()}<Button size="xs" variant="outline" onclick={onsave}>Save mine instead</Button>{/snippet}
		</Notice>
	{:else}
		<Notice tone="warn" icon="lucide:triangle-alert">
			<span class="block">This text was also changed somewhere else. Yours is on the page; the other version is:</span>
			<span class="mt-1 block max-h-40 overflow-y-auto text-foreground">
				{#each conflicts as c (c)}<q class="block line-clamp-4">{wordsOf(c.theirs)}</q>{/each}
			</span>
			{#snippet action()}
				<Button size="xs" variant="outline" onclick={both}>Keep both</Button>
				<Button size="xs" variant="ghost" onclick={() => (conflicts = [])}>Keep mine</Button>
			{/snippet}
		</Notice>
	{/if}
</div>
