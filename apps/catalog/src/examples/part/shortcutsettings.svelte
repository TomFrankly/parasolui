<script lang="ts" module>
	export const also = ['part:recordkey']
</script>

<!--
  The rebinding table over a small registry of its own: click a row and press new keys. Try ⌘T
  (the browser keeps it), a key alone (refused: it needs ⌘, Ctrl or Alt) and ⌘B (Bold has it). Bold
  and Italic share ⌘I on Windows, so the Conflicts column flags them there; Find has its own
  Windows default. The catalog's Settings › Keyboard shortcuts is the same part over the
  catalog's own actions.
-->
<script lang="ts">
	import { ActionRegistry, type KeyOverrides } from '@parasolui/ui/actions'
	import { ShortcutSettings } from '@parasolui/ui/desktop'

	const store = $state<{ current: KeyOverrides }>({ current: { italic: { windows: ['Mod+B'] } } })
	const demo = new ActionRegistry()
		.register(
			{ id: 'text.bold', label: 'Bold', group: 'Text', keys: ['Mod+B'], run: () => {} },
			{ id: 'italic', label: 'Italic', group: 'Text', keys: ['Mod+I'], run: () => {} },
			{ id: 'text.link', label: 'Add link', group: 'Text', keys: ['Mod+K', 'Mod+Shift+L'], run: () => {} },
			{ id: 'find', label: 'Find', group: 'Edit', keys: ['Mod+F'], windowsKeys: ['Ctrl+Shift+F'], run: () => {} },
			{ id: 'paste', label: 'Paste', group: 'Edit', keys: ['Mod+V'], browserKeys: true, run: () => {} },
			{ id: 'focus', label: 'Focus mode', group: 'View', run: () => {} },
			{ id: 'tool.picker', label: 'Pick an element', group: 'View', keys: ['Alt+Shift+I'], run: () => {} },
		)
		.useOverrides(store)
</script>

<div class="max-w-2xl">
	<ShortcutSettings actions={demo} />
</div>
