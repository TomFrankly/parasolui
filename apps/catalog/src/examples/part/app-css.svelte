<!-- app.css: the one focus ring and the classes that place it. Press Tab through the row of things. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import Code from '../../example/Code.svelte'
	import { press } from '../../press'

	let starred = $state(false)
	let row = $state('Inbox')
	const ROWS = ['Inbox', 'Drafts', 'Sent']
</script>

<div class="@container flex flex-col gap-3">
	<div class="grid grid-cols-1 items-center gap-x-4 gap-y-2.5 @md:grid-cols-[auto_1fr]">
		<span class="text-(length:--parasol-type-label) text-muted-foreground">any control</span>
		<div><Button size="sm" variant="outline">A kit Button</Button></div>

		<code class="text-(length:--parasol-type-label) text-muted-foreground">.parasol-focus</code>
		<div>
			<div class="chip parasol-focus inline-flex items-center text-(length:--parasol-type-label) font-medium" role="checkbox" aria-checked={starred} tabindex="0" {@attach press(() => (starred = !starred))}>
				{starred ? 'Starred' : 'Star this'}
			</div>
		</div>

		<code class="text-(length:--parasol-type-label) text-muted-foreground">.parasol-focus-inset</code>
		<div class="max-w-48 overflow-hidden rounded-lg border border-border" role="listbox" aria-label="Folders">
			{#each ROWS as r (r)}
				<div class="row parasol-focus-inset flex items-center text-(length:--parasol-type-body)" role="option" aria-selected={row === r} tabindex="0" {@attach press(() => (row = r))}>{r}</div>
			{/each}
		</div>

		<code class="text-(length:--parasol-type-label) text-muted-foreground">[data-focus-park]</code>
		<div>
			<div class="park inline-flex items-center gap-3 text-(length:--parasol-type-label) text-muted-foreground" role="listbox" aria-label="A list that only holds focus" tabindex="0" data-focus-park>
				{#each ['Takes focus,', 'draws no ring'] as word (word)}<span role="option" aria-selected="false">{word}</span>{/each}
			</div>
		</div>

		<code class="text-(length:--parasol-type-label) text-muted-foreground">.parasol-focus-within</code>
		<div><label class="field parasol-focus-within inline-flex items-center gap-2 text-(length:--parasol-type-body)"><span class="text-muted-foreground">To</span><input class="bare parasol-field-text min-w-0 text-(length:--parasol-type-body)" value="ada@example.com" aria-label="To" /></label></div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Press Tab to walk down the list. The ring sits outside the first two, inside each folder row (the list clips), nowhere on the parked box, and around the whole “To” field. Click the field instead and no ring shows.</p>
	<Code
		code={`/* parasol.css imports it for you. On its own, after kit.css: */
@import '@parasolui/ui/styles/kit.css';
@import '@parasolui/ui/styles/app.css';

<div class="row parasol-focus-inset" role="option" tabindex="0">Inbox</div>`}
	/>
</div>

<style>
	.chip,
	.park,
	.field {
		height: var(--parasol-control-h-md);
		padding-inline: var(--parasol-space-2-5);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
	}
	.chip {
		cursor: default;
		user-select: none;
	}
	.chip[aria-checked='true'] {
		background: var(--parasol-tint-active);
		color: var(--foreground-strong);
	}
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
	.bare {
		border: 0;
		background: transparent;
		color: inherit;
		font-family: inherit;
	}
</style>
