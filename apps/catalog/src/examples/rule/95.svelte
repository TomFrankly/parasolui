<!--
  Rule 95: a small window holding an app with its inspector shut. Don't: the shut pane's grip
  straddles the window's edge, so the window gets a sideways scrollbar and the whole app scrolls.
  Do: the grip lies over the main area, the window is locked and only the pane's list scrolls.
-->
<script lang="ts">
	import { scrollStop } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	const ROWS = ['Inbox', 'Today', 'Upcoming', 'Someday', 'Logbook', 'Trash']
</script>

{#snippet app(locked: boolean)}
	<div class="window h-36 parasol-focus-inset" data-locked={locked || undefined} {@attach scrollStop()} role="group" aria-label={locked ? 'A locked window' : 'A window that scrolls'}>
		<div class="app">
			<div class="main">
				<div class="head font-medium">Tasks</div>
				<ul class="list parasol-focus-inset" {@attach scrollStop()}>
					{#each ROWS as row (row)}<li>{row}</li>{/each}
				</ul>
			</div>
			<div class="dock" aria-hidden="true"><div class="grip"></div></div>
		</div>
	</div>
{/snippet}

<Compare dontNote="The shut pane's 8px grip pokes 4px past the window's edge: a sideways scrollbar appears and the whole app slides." okNote="The window is locked (overflow hidden, no overscroll) and the grip lies over the main area. Only the list scrolls.">
	{#snippet dont()}{@render app(false)}{/snippet}
	{#snippet ok()}{@render app(true)}{/snippet}
</Compare>

<style>
	.window {
		width: 100%;
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.window[data-locked] {
		overflow: hidden;
		overscroll-behavior: none;
	}
	.app {
		display: flex;
		height: 100%;
	}
	.main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.head {
		flex: none;
		padding: var(--parasol-space-1-5) var(--parasol-space-2);
		box-shadow: inset 0 -1px 0 var(--border);
	}
	.list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		margin: 0;
		padding: var(--parasol-space-1) var(--parasol-space-2);
		list-style: none;
		color: var(--muted-foreground);
	}
	.dock {
		position: relative;
		flex: none;
		width: 0;
	}
	.grip {
		position: absolute;
		inset-block: 0;
		left: -4px;
		width: var(--parasol-space-2);
		background: var(--ring);
	}
	.window[data-locked] .grip {
		left: -8px;
	}
</style>
