<!-- NumberRange: a min–max pair in a settings row. Neither end passes the other. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { NumberRange } from '@parasolui/ui/number-field'

	let delay = $state<[number, number]>([1, 3])
	let spread = $state<[number, number]>([-15, 15])
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Spawn delay"><NumberRange bind:value={delay} min={0} max={10} step={0.1} unit="s" label="Spawn delay" reset={[1, 3]} /></SettingRow>
		<SettingRow label="Random spread"><NumberRange bind:value={spread} min={-90} max={90} step={1} unit="°" label="Random spread" /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">Spawn delay: {delay[0]} to {delay[1]} s. Type, step or drag either end; the low end stops at the high end and the other way round.</p>
</div>
