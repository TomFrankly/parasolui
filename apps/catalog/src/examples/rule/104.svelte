<!--
  Rule 104: switching views keeps the open page. Don't: picking another view closes the page you
  were reading. Do: the page stays open beside the new view, as a mail app keeps the message open
  when you change folders.
-->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'

	const VIEWS = ['Table', 'Gallery', 'Board']
	let state = $state({ dont: { view: 'Table', open: 'The Harvesters' as string | null }, ok: { view: 'Table', open: 'The Harvesters' as string | null } })

	function to(side: 'dont' | 'ok', view: string) {
		state[side].view = view
		if (side === 'dont') state[side].open = null
	}
</script>

{#snippet app(side: 'dont' | 'ok')}
	{@const s = state[side]}
	<div class="app" data-testid="rule104-{side}">
		<div class="main">
			<div class="bar">
				{#each VIEWS as v (v)}
					<!-- button-ok: a tab in a drawn mock-up of the view bar -->
					<button type="button" class="tab" class:on={s.view === v} aria-pressed={s.view === v} onclick={() => to(side, v)}>{v}</button>
				{/each}
			</div>
			<div class="rows" data-view={s.view}>
				{#each [0, 1, 2, 3] as n (n)}<span></span>{/each}
			</div>
		</div>
		{#if s.open}
			<aside aria-label="Page" data-testid="rule104-{side}-page">
				<strong>{s.open}</strong>
				<span class="line"></span><span class="line short"></span>
				<!-- button-ok: the mock-up page's close, a small drawn control -->
				<button type="button" class="tab" onclick={() => (s.open = null)}>Close</button>
			</aside>
		{:else}
			<!-- button-ok: reopens the mock-up's page so the example can be tried again -->
			<button type="button" class="reopen" onclick={() => (s.open = 'The Harvesters')}>Open The Harvesters</button>
		{/if}
	</div>
{/snippet}

<Compare dontNote="The Harvesters is open. Pick Gallery: the page closes, and you have to find it again." okNote="Pick Gallery or Board: the page for The Harvesters stays open beside the new view.">
	{#snippet dont()}{@render app('dont')}{/snippet}
	{#snippet ok()}{@render app('ok')}{/snippet}
</Compare>

<style>
	.app {
		display: flex;
		width: 100%;
		min-height: calc(var(--parasol-space-12) * 2.5);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		overflow: hidden;
		font-size: var(--parasol-type-label);
	}
	.main {
		flex: 1 1 0;
		min-width: 0;
		display: grid;
		align-content: start;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2);
	}
	.bar {
		display: flex;
		gap: var(--parasol-space-1);
	}
	.tab {
		height: var(--parasol-control-h-sm);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
	}
	.tab.on {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}
	.rows {
		display: grid;
		gap: var(--parasol-space-1-5);
	}
	.rows[data-view='Gallery'],
	.rows[data-view='Board'] {
		grid-template-columns: repeat(2, 1fr);
	}
	.rows span {
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		background: var(--muted);
	}
	aside {
		flex: 0 0 45%;
		display: grid;
		align-content: start;
		gap: var(--parasol-space-1-5);
		padding: var(--parasol-space-2);
		border-left: 1px solid var(--border);
	}
	.line {
		height: var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		background: var(--muted);
	}
	.line.short {
		width: 60%;
	}
	.reopen {
		align-self: center;
		margin: var(--parasol-space-2);
		padding: 0 var(--parasol-space-2);
		height: var(--parasol-control-h-sm);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		white-space: nowrap;
	}
</style>
