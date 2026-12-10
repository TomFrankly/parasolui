<!-- XYPad: two linked numbers set by dragging a dot, with a typed field for each. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { XYPad } from '@parasolui/ui/xy-pad'
	import { modKey } from '@parasolui/ui/pointer'

	let offset = $state<[number, number]>([12, -8])
	let launch = $state<[number, number]>([300, 450])
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Hitbox offset">
			<XYPad bind:value={offset} label="Hitbox offset" x={{ min: -40, max: 40, step: 1, unit: 'px' }} y={{ min: -40, max: 40, step: 1, unit: 'px' }} reset={[0, 0]} />
		</SettingRow>
		<SettingRow label="Wall kick">
			<XYPad bind:value={launch} label="Wall kick" yUp x={{ min: 0, max: 600, step: 10, unit: 'px/s', label: 'Out' }} y={{ min: 0, max: 900, step: 10, unit: 'px/s', label: 'Up' }} reset={[300, 450]} />
		</SettingRow>
	</div>
	<p class="text-label text-muted-foreground">
		Press anywhere in a pad to put the dot there, then drag (Shift for round values, {modKey} for a quarter of the speed). Focus the dot: Left and Right move x, Up and Down move y, Shift takes ten steps, Home and End send x to its ends. Double-click a pad to go back to its default. Hitbox offset's y grows downward, as on screen; Wall kick's grows upward.
	</p>
</div>
