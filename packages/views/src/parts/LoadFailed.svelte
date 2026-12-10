<!--
  What a placeholder (PageWait, PanelWait, SettingsWait) shows when the code it waits for didn't
  load: says so, with Try again, which fetches it anew (parts/lazy). When trying again can't help
  (it failed again, or the app was updated and its files are gone), the button reloads the page.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import type { Lazy } from './lazy.svelte'

	let { code, what }: { code: Lazy<unknown>; what: string } = $props()

	const retry = (): void => void code.load().catch(() => {})
</script>

<div class="dv-load-failed" role="alert" data-testid="load-failed">
	<p>{what} didn't load.{#if code.reload} Reload the page to get it.{/if}</p>
	{#if code.reload}
		<Button variant="outline" size="sm" onclick={() => location.reload()} data-testid="load-reload">Reload</Button>
	{:else}
		<Button variant="outline" size="sm" onclick={retry} disabled={code.loading} data-testid="load-retry">Try again</Button>
	{/if}
</div>

<style>
	.dv-load-failed {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
		line-height: var(--parasol-leading-caption);
	}
</style>
