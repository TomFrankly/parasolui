<!--
  The settings panel while its code is on its way (toolbar/panels.ts): the docked panel's box at
  its width, fetched the moment it opens, so the layout beside it takes its final width at once.
-->
<script lang="ts">
	import { toolbarPanels } from '../host-later'

	toolbarPanels.preload()
</script>

<aside class="dv-settings dv-settings-wait" aria-label="View settings" aria-busy="true" data-testid="settings-wait"></aside>

<style>
	/* ViewSettings' own box (.dv-settings): its width, rule and fill. */
	.dv-settings-wait {
		width: 20rem;
		max-width: 100%;
		min-height: 0;
		flex: none;
		border-inline-start: 1px solid var(--border);
		background: var(--background);
	}
</style>
