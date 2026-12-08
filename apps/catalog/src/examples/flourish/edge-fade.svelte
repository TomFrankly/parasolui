<!-- Scroll edge fades: on in the kit (edge-fade.css), on a kit ScrollArea. The switch turns it off page-wide. Scroll the list. -->
<script lang="ts">
	import { ScrollArea } from '@parasolui/ui/scroll-area'
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'edge-fade': on })
		return () => setFlourishFlags({})
	})

	const LONG = ['Quarterly plan', 'Offsite notes', 'Hiring loop', 'Launch checklist', 'Pricing page', 'Onboarding emails', 'Press kit', 'Roadmap', 'Design review', 'Support macros', 'Billing FAQ', 'Changelog', 'Brand guide', 'Team handbook']
	const SHORT = LONG.slice(0, 3)
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Scroll edge fades" />Scroll edge fades</label>
	<div class="grid grid-cols-2 gap-3">
		{#each [LONG, SHORT] as rows, i (i)}
			<ScrollArea class="h-40 rounded-lg border border-border">
				<div class="flex flex-col p-1" role="list" aria-label={i === 0 ? 'A list that scrolls' : 'A list that fits'}>
					{#each rows as row (row)}<div class="row" role="listitem">{row}</div>{/each}
				</div>
			</ScrollArea>
		{/each}
	</div>
	<p class="caption">
		Scroll the left list. On, its bottom edge fades while there is more below, the top fades once you have scrolled, and each fade goes at
		its end. The right list fits, so it never fades. It needs a browser with scroll timelines; in others the stylesheet does nothing. The kit loads <code>edge-fade.css</code>, so this is on everywhere; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.row {
		display: flex;
		flex: none;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
