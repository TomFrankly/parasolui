<!-- Rule 12 broken on purpose: a sidebar that opens by transitioning its width, so both panes are laid out again every frame. -->
<script lang="ts">
	let { open }: { open: boolean } = $props()
</script>

<div class="split">
	<aside class="side" class:open aria-hidden={!open}>
		<div class="inner">Filters: unread, starred, has files</div>
	</aside>
	<p class="main">The main pane wraps its text to the room it has. Watch these lines while the sidebar opens.</p>
</div>

<style>
	.split {
		display: flex;
		height: 7rem;
		overflow: hidden;
		font-size: var(--parasol-type-label);
	}
	.side {
		flex: none;
		width: 0;
		overflow: hidden;
		color: var(--muted-foreground);
		transition: width var(--parasol-duration-page) var(--parasol-ease-in);
	}
	.side.open {
		width: 6.5rem;
	}
	.inner {
		padding-right: var(--parasol-space-3);
	}
	.main {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
</style>
