<!-- NumberRoll: a count that rolls its digits when it changes, as a sidebar row, a group and a panel button show it. -->
<script module lang="ts">
	export const also = ['flourish:number-roll']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { NumberRoll } from '@parasolui/ui/number-roll'

	let count = $state(98)
	const pct = (n: number) => (n / 1000).toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 1 })
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => count++}>Add 1</Button>
		<Button size="sm" variant="ghost" onclick={() => (count = Math.max(0, count - 1))}>Take 1</Button>
		<Button size="sm" variant="ghost" onclick={() => (count += 137)}>Add 137</Button>
		<Button size="sm" variant="ghost" onclick={() => (count = 9)}>Set to 9</Button>
	</div>
	<div class="grid max-w-sm grid-cols-[8rem_1fr] items-center gap-x-3 gap-y-2 text-label">
		<span class="text-muted-foreground">Count</span>
		<span class="text-title font-semibold"><NumberRoll value={count} /></span>
		<span class="text-muted-foreground">With a format</span>
		<span><NumberRoll value={count} format={pct} /> of 1,000</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press the buttons. Only the digits that change roll; going from 99 to 100 brings a new digit in. Press quickly and a roll turns around
		mid-way. Copy the number and you get the plain text.
	</p>
</div>
