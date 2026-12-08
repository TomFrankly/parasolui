<!-- Tabular numbers: on in the kit (tabular.css). The switch turns it off page-wide. A running clock and a column of figures. -->
<script lang="ts">
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'tabular': on })
		return () => setFlourishFlags({})
	})

	// A clock in tenths of a second, so its digits keep changing.
	let tenths = $state(0)
	$effect(() => {
		const timer = setInterval(() => (tenths += 1), 100)
		return () => clearInterval(timer)
	})
	const two = (n: number) => String(n).padStart(2, '0')
	const clock = $derived(`${two(Math.floor(tenths / 600) % 60)}:${two(Math.floor(tenths / 10) % 60)}.${tenths % 10}`)

	const ROWS = [
		{ name: 'Hosting', amount: '1,111.10' },
		{ name: 'Design tools', amount: '908.45' },
		{ name: 'Domains', amount: '71.17' },
		{ name: 'Fonts', amount: '400.00' },
	]
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Tabular numbers" />Tabular numbers</label>
	<div class="scene max-w-xs">
		<div class="line"><time>{clock}</time><span class="after">recording</span></div>
		<table class="w-full">
			<tbody>
				{#each ROWS as row (row.name)}
					<tr><th scope="row" class="font-normal">{row.name}</th><td>{row.amount}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="caption">
		Watch the word after the clock, and the right-hand column. On, every digit is the same width: the word stays still and the figures line up
		digit under digit. Off, a 1 is narrower than a 0, so the word jitters and the columns drift. The kit loads <code>tabular.css</code>, so this is on everywhere; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.line {
		display: flex;
		align-items: baseline;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-heading);
	}
	.after {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	table {
		border-collapse: collapse;
	}
	th {
		padding: var(--parasol-space-1) 0;
		text-align: start;
		color: var(--muted-foreground);
	}
	td {
		padding: var(--parasol-space-1) 0;
		text-align: end;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
