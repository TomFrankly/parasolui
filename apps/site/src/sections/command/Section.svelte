<!--
  The landing page's Command bar section: a drawn notes app as a calm background, and one button in
  the middle that opens the site's own command bar (page/command-bar.ts), the same one ⌘K (Ctrl+K
  off a Mac) opens anywhere on the page. The bar is the kit's CommandPalette on an ActionRegistry of
  the site's commands (page/site-actions.ts).

  On a phone the section stays live (`data-section-controls`): the button is the whole demo.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ShortcutKeys, isMacOs } from '@parasolui/ui/shortcut-keys'
	import { bindingKeys } from '@parasolui/ui/actions'
	import { openCommandBar } from '../../page/command-bar'
	import Backdrop from './Backdrop.svelte'

	/** Below this width (px) the drawn app shows its page alone. */
	const NARROW = 640

	let width = $state(0)
	const narrow = $derived(width > 0 && width < NARROW)
	const keys = bindingKeys('Mod+K', isMacOs())
</script>

<div class="cmd-section" bind:clientWidth={width}>
	<Backdrop {narrow} />
	<div class="cmd-open" class:narrow data-section-controls>
		<Button variant="outline" size="lg" class="cmd-open-button" onclick={() => void openCommandBar()}>
			<ParasolIcon name="lucide:command" />
			<span class="cmd-open-text">Open the command bar</span>
			<ShortcutKeys {keys} aria-label={isMacOs() ? 'Command K' : 'Control K'} />
		</Button>
	</div>
</div>

<style>
	.cmd-section {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		color: var(--foreground);
		isolation: isolate;
	}
	.cmd-open {
		position: absolute;
		inset: 0;
		display: grid;
		/* As wide as the frame at most, so the button is never wider than it. */
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		padding: var(--parasol-space-4);
		pointer-events: none;
		& :global(.cmd-open-button) {
			pointer-events: auto;
			height: calc(var(--parasol-space-4) * 4);
			gap: var(--parasol-space-3);
			padding: 0 var(--parasol-space-5) 0 var(--parasol-space-5);
			border-radius: calc(var(--parasol-radius-6, 0.375rem) * 2.5);
			border-color: var(--border);
			background: var(--popover);
			color: var(--popover-foreground);
			box-shadow: var(--parasol-dialog-shadow);
			font-size: var(--parasol-type-heading);
		}
		& :global(.cmd-open-button:hover) {
			background: color-mix(in srgb, var(--popover) 92%, var(--foreground));
		}
		& :global(.cmd-open-button > svg) {
			width: var(--parasol-space-5);
			height: var(--parasol-space-5);
		}
	}
	/* A narrow frame: a size down, and the words wrap before anything is cut. */
	.cmd-open.narrow :global(.cmd-open-button) {
		max-width: 100%;
		gap: var(--parasol-space-2);
		padding-inline: var(--parasol-space-4);
		font-size: var(--parasol-type-page-body);
	}
	.cmd-open-text {
		min-width: 0;
		text-wrap: balance;
	}
	.narrow .cmd-open-text {
		white-space: normal;
	}
</style>
