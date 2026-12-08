<!--
  Rule 97: deleting a row from a short list. Don't: Delete asks first, in a confirm that says it
  can't be undone, and once you agree the row is gone without a word. Do: Delete deletes at once and
  a toast names what went, with Undo, which puts it back where it was.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import Compare from '../../example/Compare.svelte'

	const MUGS = ['Mocha', 'Latte', 'Cortado']
	let rows = $state({ dont: [...MUGS], ok: [...MUGS] })
	/** The row the Don't side is asking about. */
	let asking = $state<string | null>(null)
	const toasts = createToaster()

	function remove(name: string) {
		const at = rows.ok.indexOf(name)
		rows.ok = rows.ok.filter((r) => r !== name)
		toasts.show({
			status: 'success',
			title: `Deleted ${name}`,
			action: { label: 'Undo', undo: true, onClick: () => (rows.ok = [...rows.ok.slice(0, at), name, ...rows.ok.slice(at)]) },
		})
	}
</script>

{#snippet list(key: 'dont' | 'ok')}
	<ul class="rows" aria-label="Mugs">
		{#each rows[key] as name (name)}
			<li class="row">
				<span class="flex-1">{name}</span>
				<Button size="icon-sm" variant="ghost" aria-label="Delete {name}" onclick={() => (key === 'ok' ? remove(name) : (asking = name))} data-testid="rule97-{key}-delete" {@attach shellTooltip('Delete (⌫)')}><ParasolIcon name="lucide:trash-2" /></Button>
			</li>
		{/each}
	</ul>
{/snippet}

<Compare dontNote="Delete stops to ask, says it can’t be undone, and once you agree the row is gone without a word." okNote="Delete deletes at once. A toast says what went, with Undo (or ⌘Z), which puts it back where it was.">
	{#snippet dont()}
		<div class="box">
			{@render list('dont')}
			{#if asking}
				<div class="confirm" role="alertdialog" aria-label="Delete {asking}?">
					<span>Delete {asking}? This can’t be undone.</span>
					<div class="flex justify-end gap-2">
						<Button size="sm" variant="secondary" onclick={() => (asking = null)}>Cancel</Button>
						<Button size="sm" variant="destructive" onclick={() => ((rows.dont = rows.dont.filter((r) => r !== asking)), (asking = null))}>Delete</Button>
					</div>
				</div>
			{/if}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="box">
			{@render list('ok')}
			<Toaster toaster={toasts} undoKey hotkeys={false} label="Example notifications" />
		</div>
	{/snippet}
</Compare>

<style>
	.box {
		position: relative;
		min-height: calc(var(--parasol-space-12) * 3.5);
		width: 100%;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-2);
		box-shadow: inset 0 -1px 0 var(--border);
	}
	.confirm {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		margin-top: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
	}
</style>
