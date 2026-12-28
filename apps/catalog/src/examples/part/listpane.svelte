<!-- ListPane with its ListSearch: 400 generated messages, so the keys and the windowing show. Pinned and Inbox are heading rows (`heading`): the keys step over them. A search shows the matches without them; few enough to fit and the list's sides are even (`paneEnd`). -->
<script lang="ts" module>
	export const also = ['part:paneend']
</script>

<script lang="ts">
	import { EmptyState, ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'
	import { Tag } from '@parasolui/ui/tag'

	type Message = { id: string; from: string; subject: string; date: string; label: (typeof LABELS)[number] }
	type Entry = Message | { id: string; heading: string }

	const LIST_ID = 'example-listpane'
	const PEOPLE = ['Ada Okafor', 'Ben Lindqvist', 'Chloe Tran', 'Dev Malhotra', 'Elena Rossi', 'Farid Haddad', 'Grace Kim', 'Hugo Martin']
	const SUBJECTS = ['Quarterly report', 'Lunch on Friday?', 'Invoice 2041', 'Notes from the review', 'Draft of the launch post', 'Your flight is booked', 'New sign-in to your account']
	const LABELS = [
		{ label: 'Work', hue: 'blue' },
		{ label: 'Travel', hue: 'teal' },
		{ label: 'Money', hue: 'amber' },
	] as const

	const messages: Message[] = Array.from({ length: 400 }, (_, i) => ({
		id: `m${i}`,
		from: PEOPLE[(i * 5) % PEOPLE.length],
		subject: SUBJECTS[(i * 3) % SUBJECTS.length],
		date: new Date(2026, 10, 11 - Math.floor(i / 3)).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
		label: LABELS[i % LABELS.length],
	}))

	let query = $state('')
	let selected = $state<string | null>(null)
	let opened = $state('')
	let list = $state<ListPane<Entry> | null>(null)
	let frame = $state<HTMLElement | null>(null)
	let drawn = $state(0)

	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean))
	const PINNED = 3
	const matches = $derived(words.length ? messages.filter((m) => words.every((w) => `${m.from} ${m.subject} ${m.label.label}`.toLowerCase().includes(w))) : messages)
	const shown: Entry[] = $derived(
		words.length ? matches : [{ id: 'h-pinned', heading: 'Pinned' }, ...messages.slice(0, PINNED), { id: 'h-inbox', heading: 'Inbox' }, ...messages.slice(PINNED)],
	)
	const index = $derived(shown.findIndex((m) => m.id === selected))

	/** How many rows are in the page right now (the list draws only those near the view). */
	function count() {
		requestAnimationFrame(() => (drawn = frame?.querySelectorAll('[role="option"]').length ?? 0))
	}
	$effect(() => {
		void shown.length
		count()
	})
</script>

<div class="flex flex-col gap-2">
	<div class="frame flex h-72 flex-col" bind:this={frame} onscrollcapture={count}>
		<ListSearch bind:value={query} {list} listId={LIST_ID} activeIndex={index} placeholder="Search by sender or subject" label="Search messages" shortcut={null} />
		<ListPane bind:this={list} items={shown} key={(m) => m.id} bind:selected label="Messages" listId={LIST_ID} autoSelect {query} heading={(m) => ('heading' in m ? m.heading : null)} onopen={(m, via) => 'from' in m && (opened = `${m.from}: ${m.subject}, by ${via === 'key' ? '↵' : 'a click'}`)}>
			{#snippet row(m)}
				{#if 'from' in m}
					<ListRow title={m.from} meta={m.date}>
						{#snippet sub()}
							<Tag label={m.label.label} hue={m.label.hue} size="sm" />
							<span class="subject">{m.subject}</span>
						{/snippet}
					</ListRow>
				{/if}
			{/snippet}
			{#snippet empty()}
				<EmptyState icon="lucide:search-x" title="No messages match “{query.trim()}”" />
			{/snippet}
		</ListPane>
	</div>
	<p class="caption">
		{matches.length} messages, {drawn} rows in the page. Click the list, then press ↑ ↓, Page Down, Home and End: the next row always peeks. ↵ or a click opens a row{opened ? ` (last opened: ${opened})` : ''}.
	</p>
</div>

<style>
	.frame {
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.subject {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
