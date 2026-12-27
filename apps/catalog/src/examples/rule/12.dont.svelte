<!-- Rule 12 broken on purpose: a panel inside a card that opens by transitioning its width, with nothing holding its text at its final width, so the panel's own text rewraps every frame. -->
<script lang="ts">
	let { open }: { open: boolean } = $props()
</script>

<div class="split">
	<aside class="side" class:open aria-hidden={!open}>
		<div class="inner">Filters: unread, starred, has files, from people you follow</div>
	</aside>
	<p class="main">The card wraps its text to the room it has. Watch the panel's own words while it opens.</p>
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
