<script lang="ts" module>
	export const also = ['flourish:hover-peek']
</script>

<!--
  HoverPeek: three linked projects as ref chips. Rest the pointer on one for half a second and a
  card shows what it is; sweep across them and nothing opens. Move onto the card and it stays.
-->
<script lang="ts">
	import { HoverPeek, RefChip } from '@parasolui/ui/value'

	const projects = [
		{ name: 'Launch plan', kind: 'Project · On track', tasks: 4, lead: 'Ana', text: 'Everything for the November launch: the site, the post and the mail.' },
		{ name: 'Sign-up flow', kind: 'Project · At risk', tasks: 9, lead: 'Sam', text: 'Fewer steps from the landing page to a first saved board.' },
		{ name: 'Billing move', kind: 'Project · Done', tasks: 12, lead: 'Kai', text: 'Invoices from the new provider, with the old ones kept for a year.' },
	]
	let opened = $state('')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2 text-body">
		<span class="text-muted-foreground">Projects</span>
		{#each projects as p (p.name)}
			<HoverPeek>
				<RefChip label={p.name} onopen={() => (opened = p.name)} />
				{#snippet peek()}
					<div class="flex items-baseline gap-2"><strong class="min-w-0 flex-1 truncate">{p.name}</strong><span class="text-label text-muted-foreground">{p.kind}</span></div>
					<div class="text-label"><span class="text-muted-foreground">Tasks</span> {p.tasks} · <span class="text-muted-foreground">Lead</span> {p.lead}</div>
					<p class="m-0 text-label text-muted-foreground">{p.text}</p>
				{/snippet}
			</HoverPeek>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">{opened ? `Opened ${opened}.` : 'Click a chip to open it; the card is only a preview.'}</p>
</div>
