<!-- scrollbars.css: the one app scrollbar, an 8px thumb 3px in from its edge, in a list and in a menu-sized one. -->
<script lang="ts">
	import Code from '../../example/Code.svelte'
	import { press } from '../../press'

	const ROWS = ['Inbox', 'Drafts', 'Sent', 'Archive', 'Receipts', 'Travel', 'Reading list', 'Recipes', 'Taxes', 'Trash']
	let wide = $state('Sent')
	let narrow = $state('Sent')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-3">
		{#each [{ name: 'A list', cls: 'h-36', get: () => wide, set: (r: string) => (wide = r) }, { name: 'A short one', cls: 'h-24', get: () => narrow, set: (r: string) => (narrow = r) }] as box (box.name)}
			<div class="flex min-w-44 flex-1 flex-col gap-1.5">
				<code class="text-(length:--parasol-type-label) text-muted-foreground">{box.name}</code>
				<div class="overflow-y-auto rounded-lg border border-border bg-card {box.cls}" role="listbox" aria-label={box.name}>
					{#each ROWS as r (r)}
						<div class="row parasol-focus-inset flex items-center text-(length:--parasol-type-body)" role="option" aria-selected={box.get() === r} tabindex="0" {@attach press(() => box.set(r))}>{r}</div>
					{/each}
				</div>
			</div>
		{/each}
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Scroll both lists. Every scroller gets the same scrollbar with nothing set: an 8px thumb, no track, 3px in from the edge, so it never touches the edge or a highlighted row. The sizes are tokens: <code>--parasol-scrollbar-thumb</code>, <code>--parasol-scrollbar-inset</code> and <code>--parasol-scrollbar-gutter</code>.</p>
	<Code
		code={`/* parasol.css imports it for you. On its own, after kit.css: */
@import '@parasolui/ui/styles/kit.css';
@import '@parasolui/ui/styles/scrollbars.css';

/* Nothing on the scroller itself: */
<div class="overflow-y-auto">…rows…</div>`}
	/>
</div>

<style>
	.row {
		height: var(--parasol-row-h);
		padding-inline: var(--parasol-space-2-5);
		cursor: default;
		user-select: none;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
	}
	.row[aria-selected='true'] {
		background: var(--parasol-tint-active);
		color: var(--foreground-strong);
	}
</style>
