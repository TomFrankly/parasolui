<!-- Notice: every tone over a pane, one with an action (Retry clears the error for a moment), and a bar across a pane's full width. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Notice } from '@parasolui/ui/notice'

	let failed = $state(true)
	let tries = $state(0)
	function retry() {
		tries++
		failed = false
		setTimeout(() => (failed = true), 1200)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		<Notice>Showing the 200 newest entries.</Notice>
		<Notice tone="info" icon="lucide:info">A new version is ready. It installs when you quit.</Notice>
		<Notice tone="warn" icon="lucide:wifi-off">Offline. Showing what’s loaded.</Notice>
		{#if failed}
			<Notice tone="error" icon="lucide:triangle-alert">
				Couldn’t sync 3 notes. They are saved on this Mac.
				{#snippet action()}<Button size="xs" variant="outline" onclick={retry}>Retry</Button>{/snippet}
			</Notice>
		{:else}
			<Notice icon="lucide:loader-circle">Syncing 3 notes…</Notice>
		{/if}
	</div>
	<!-- A column that pads its text by the page pad gives a bar in it the same gutter. -->
	<div class="overflow-hidden rounded-lg border border-border [--parasol-bar-gutter:var(--parasol-page-pad)] [--parasol-bar-gutter-end:var(--parasol-page-pad)]">
		<div class="px-(--parasol-page-pad) py-2 text-(length:--parasol-type-label) font-medium">Invoice and export for my refund</div>
		<Notice tone="warn" variant="bar" icon="lucide:triangle-alert">
			One attachment is a file type that can run code.
			{#snippet action()}<Button size="xs" variant="ghost">Details</Button>{/snippet}
		</Notice>
		<p class="m-0 px-(--parasol-page-pad) py-3 text-(length:--parasol-type-label) text-muted-foreground">The thread’s messages start here.</p>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">The four tones: neutral, info, warn, error, then a warn bar over a thread. Press Retry on the last one. {tries ? `Tried ${tries} time${tries === 1 ? '' : 's'}.` : ''}</p>
</div>
