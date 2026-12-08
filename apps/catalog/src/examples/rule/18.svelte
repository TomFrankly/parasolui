<!--
  Rule 18: the same confirm as a home-made card (focus stays behind it, no keys) and as the kit
  Dialog, whose footer parts bring the keys: one that can be undone (↵) and one that can't (⌘↵).
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as Dialog from '@parasolui/ui/dialog'
	import Compare from '../../example/Compare.svelte'
	import { toaster } from '../../toaster'

	let fake = $state(false)
	let open = $state(false)
	let forever = $state(false)
	let last = $state('Nothing yet')

	function ask(cannotUndo: boolean) {
		forever = cannotUndo
		open = true
	}

	function confirm() {
		open = false
		if (forever) {
			last = 'Deleted forever'
			return
		}
		last = 'Discarded'
		toaster.show({ status: 'success', title: 'Draft discarded', action: { label: 'Undo', undo: true, onClick: () => (last = 'Restored') } })
	}
</script>

<Compare
	dontNote="Open it with ↵. Focus stays on the button behind the card, Esc does nothing and no button shows a key. Only Tab or the mouse gets you to Cancel."
	okNote="Open each with ↵. Discard opens on its primary and ↵ confirms. Delete opens on Cancel and takes ⌘↵ (Ctrl+↵) only. In both, Esc cancels, ← → move between the buttons, and focus returns to the button you opened it from."
>
	{#snippet dont()}
		<div class="spot min-h-32">
			<Button size="sm" variant="secondary" onclick={() => (fake = true)}>Discard draft…</Button>
			{#if fake}
				<div class="card" role="group" aria-label="Discard 1 draft? (home-made)">
					<span class="font-medium">Discard 1 draft?</span>
					<div class="foot">
						<Button size="sm" variant="ghost" onclick={() => (fake = false)}>Cancel</Button>
						<Button size="sm" variant="destructive" onclick={() => (fake = false)}>Discard</Button>
					</div>
				</div>
			{/if}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="spot min-h-32">
			<div class="pair">
				<Button size="sm" variant="secondary" onclick={() => ask(false)}>Discard draft…</Button>
				<Button size="sm" variant="secondary" onclick={() => ask(true)}>Delete forever…</Button>
			</div>
			<span class="last" aria-live="polite">Last answer: {last}</span>
		</div>
	{/snippet}
</Compare>

<Dialog.Root bind:open>
	<Dialog.Content look="surface" size="sm" showCloseButton={false}>
		<Dialog.Header>
			<Dialog.Title>{forever ? 'Delete 1 draft forever?' : 'Discard 1 draft?'}</Dialog.Title>
			<Dialog.Description>{forever ? 'This can’t be undone.' : 'You can undo this from the toast.'}</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Dialog.Cancel />
			<Dialog.Action destructive undoable={!forever} onclick={confirm}>{forever ? 'Delete' : 'Discard'}</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<style>
	.spot {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.pair {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--parasol-space-2);
	}
	.last {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	/* Over the button, like a dialog over the page, but nothing moves focus into it. */
	.card {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
		font-size: var(--parasol-type-body);
	}
	.foot {
		display: flex;
		justify-content: flex-end;
		gap: var(--parasol-space-2);
	}
</style>
