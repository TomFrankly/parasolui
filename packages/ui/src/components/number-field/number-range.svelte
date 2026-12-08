<!--
  A min–max range as two number fields, for a settings row: "Spawn delay 1 – 3 s". Each
  field types, steps and drags as a NumberField does, and neither passes the other. For a range on
  a track, use the Slider with two thumbs.

    <SettingRow label="Spawn delay"><NumberRange bind:value min={0} max={10} step={0.1} unit="s" label="Spawn delay" /></SettingRow>
-->
<script lang="ts">
	import NumberField from './number-field.svelte'

	let {
		value = $bindable([0, 1]),
		min = -Infinity,
		max = Infinity,
		step = 1,
		unit = '',
		label,
		disabled = false,
		reset,
		log = false,
		onchange,
	}: {
		/** The low end and the high end. */
		value: [number, number]
		min?: number
		max?: number
		step?: number
		unit?: string
		/** The accessible name: the fields are "{label}, lowest" and "{label}, highest". */
		label: string
		disabled?: boolean
		/** The pair a double-click on either unit goes back to. */
		reset?: [number, number]
		log?: boolean
		onchange?: (value: [number, number]) => void
	} = $props()

	function set(i: 0 | 1, n: number) {
		const next: [number, number] = i === 0 ? [n, value[1]] : [value[0], n]
		value = next
		onchange?.(next)
	}
</script>

<span class="parasol-number-range flex items-center gap-1.5">
	<NumberField value={value[0]} onchange={(n) => set(0, n)} {min} max={value[1]} {step} {unit} {disabled} {log} reset={reset?.[0]} label="{label}, lowest" />
	<span class="text-muted-foreground" aria-hidden="true">–</span>
	<NumberField value={value[1]} onchange={(n) => set(1, n)} min={value[0]} {max} {step} {unit} {disabled} {log} reset={reset?.[1]} label="{label}, highest" />
</span>
