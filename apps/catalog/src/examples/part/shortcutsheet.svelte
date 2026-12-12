<!--
  The catalog's own ? sheet (every action with keys in its registry), and the same sheet over the
  demo palette's made-up commands. Try searching "ctrl k" or "cmd n", and flip Mac / Windows.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import { ShortcutSheet } from '@parasolui/ui/desktop'
	import { ui } from '../../ui.svelte'
	import { paletteDemo } from '../../palette-demo.svelte'

	let demo = $state(false)
</script>

<div class="flex flex-wrap items-center gap-3">
	<Button size="sm" variant="secondary" onclick={() => (ui.shortcuts = true)}>Keyboard shortcuts <ShortcutKeys keys="?" /></Button>
	<Button size="sm" variant="secondary" onclick={() => (demo = true)}>The demo's shortcuts</Button>
</div>
<ShortcutSheet bind:open={demo} actions={paletteDemo} title="Demo shortcuts" />
