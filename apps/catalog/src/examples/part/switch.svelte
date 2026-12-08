<script lang="ts">
	import { Switch } from '@parasolui/ui/switch'
	import { SettingRow } from '@parasolui/ui/desktop'
	let on = $state(true)
	let off = $state(false)
</script>

<div class="flex flex-col">
	<SettingRow label="Reduce motion"><Switch bind:checked={on} aria-label="Reduce motion" /></SettingRow>
	<SettingRow label="Show line numbers"><Switch bind:checked={off} aria-label="Show line numbers" /></SettingRow>
</div>
