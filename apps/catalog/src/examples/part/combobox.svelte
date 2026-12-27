<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Combobox } from '@parasolui/ui/combobox'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Label } from '@parasolui/ui/label'
	import { shellTooltip } from '@parasolui/ui/desktop'

	type Row = { id: string; text: string; header?: boolean; off?: boolean }
	const uid = $props.id()

	const PEOPLE: Row[] = [
		{ id: 'h-team', text: 'Your team', header: true },
		{ id: 'ana', text: 'Ana Ruiz' },
		{ id: 'ben', text: 'Ben Okafor' },
		{ id: 'chloe', text: 'Chloe Martin' },
		{ id: 'h-guests', text: 'Guests', header: true },
		{ id: 'dev', text: 'Dev Patel' },
		{ id: 'emi', text: 'Emi Sato (invite pending)', off: true },
	]
	let owner = $state('ben')
	let query = $state('')
	/** The rows that match the search; a heading stays only while a row under it does. */
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase()
		if (!q) return PEOPLE
		const hits = PEOPLE.filter((r) => r.header || r.text.toLowerCase().includes(q))
		return hits.filter((r, i) => !r.header || (hits[i + 1] !== undefined && !hits[i + 1].header))
	})
	const ownerName = $derived(PEOPLE.find((r) => r.id === owner)?.text ?? 'Nobody')

	const LABELS: Row[] = ['Bug', 'Design', 'Docs', 'Feature', 'Question'].map((text) => ({ id: text.toLowerCase(), text }))
	let labels = $state<string[]>(['design'])
	const toggle = (id: string) => (labels = labels.includes(id) ? labels.filter((l) => l !== id) : [...labels, id])
	const COUNTRIES: Row[] = ['Argentina', 'Australia', 'Canada', 'Denmark', 'Japan', 'Kenya', 'New Zealand', 'Portugal'].map((text) => ({ id: text.toLowerCase(), text }))
	let country = $state<string | null>(null)
	let countryQuery = $state('')
	const countries = $derived(COUNTRIES.filter((r) => r.text.toLowerCase().includes(countryQuery.trim().toLowerCase())))
	const labelNames = $derived(LABELS.filter((r) => labels.includes(r.id)).map((r) => r.text))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-4">
		<div class="flex flex-col gap-1.5">
			<Label id="{uid}-owner" for="{uid}-owner-button">Owner</Label>
			<Combobox
				bind:query
				search
				searchPlaceholder="Search people"
				emptyText="Nobody by that name"
				listLabel="People"
				items={shown}
				key={(r) => r.id}
				label={(r) => r.text}
				header={(r) => !!r.header}
				disabled={(r) => !!r.off}
				selected={(r) => r.id === owner}
				onSelect={(r) => (owner = r.id)}
			>
				{#snippet trigger({ props })}
					<Button {...props} id="{uid}-owner-button" variant="outline" class="w-48 justify-between" aria-labelledby="{uid}-owner {uid}-owner-value">
						<span id="{uid}-owner-value" class="truncate">{ownerName}</span>
						<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4" />
					</Button>
				{/snippet}
			</Combobox>
		</div>
		<div class="flex flex-col gap-1.5">
			<Label id="{uid}-labels" for="{uid}-labels-button">Labels</Label>
			<Combobox
				multiple
				listLabel="Labels"
				items={LABELS}
				key={(r) => r.id}
				label={(r) => r.text}
				selected={(r) => labels.includes(r.id)}
				onSelect={(r) => toggle(r.id)}
			>
				{#snippet trigger({ props })}
					<!-- The picked labels can outrun the button: the tooltip has them all. -->
					<Button {...props} id="{uid}-labels-button" variant="outline" class="w-48 justify-between" aria-labelledby="{uid}-labels {uid}-labels-value" {@attach shellTooltip(labelNames.length > 1 ? labelNames.join(', ') : undefined)}>
						<span id="{uid}-labels-value" class="truncate">{labelNames.length ? labelNames.join(', ') : 'No labels'}</span>
						<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4" />
					</Button>
				{/snippet}
			</Combobox>
		</div>
		<div class="flex flex-col gap-1.5">
			<Label id="{uid}-country">Country</Label>
			<!-- trigger="select": the kit Select's own trigger, so it looks like a dropdown without a search. -->
			<Combobox
				trigger="select"
				bind:query={countryQuery}
				search
				searchPlaceholder="Search countries"
				placeholder="Pick a country"
				triggerProps={{ 'aria-labelledby': `${uid}-country`, class: 'w-48', 'data-testid': 'combobox-select-trigger' }}
				listLabel="Countries"
				items={countries}
				key={(r) => r.id}
				label={(r) => r.text}
				selected={(r) => r.id === country}
				onSelect={(r) => (country = r.id)}
			/>
		</div>
	</div>
	<p class="text-label text-muted-foreground">
		Owner: {ownerName}. Labels: {labelNames.length ? labelNames.join(', ') : 'none'}. Open Owner and type to filter, then press Enter. Labels has no search field, picks several and stays open; type a letter to jump to a row. Country has the same trigger as a Select (`trigger="select"`).
	</p>
</div>
