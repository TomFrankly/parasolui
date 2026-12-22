<!-- The kit's emoji in the icon picker, opened from App.svelte: a list that loads later, for offline.spec.ts. -->
<script lang="ts">
	import { addIcon } from '@iconify/svelte'
	import base from '@parasolui/ui/icons/base.json'
	import { IconPicker } from '@parasolui/ui/icon-picker'
	import { emoji, iconText, type IconValue } from '@parasolui/ui/icon-value'

	// The picker's own icons, which an app registers in its app-icons.ts (this one is built without).
	for (const [name, icon] of Object.entries(base)) addIcon(name, icon)
	let value = $state<IconValue | null>(null)
</script>

<IconPicker {value} onpick={(v) => (value = v)} sources={[emoji()]} label="Page icon" />
<p data-testid="picked">{value ? iconText(value) : ''}</p>
