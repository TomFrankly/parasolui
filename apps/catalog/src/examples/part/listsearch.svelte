<!-- ListSearch driving a short ListPane: the arrows move the selection while the caret stays in the field. -->
<script lang="ts">
	import { EmptyState, ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'

	type Contact = { id: string; name: string; phone: string }
	const LIST_ID = 'example-listsearch'
	const contacts: Contact[] = [
		['Ada Okafor', '555 0101'],
		['Ben Lindqvist', '555 0114'],
		['Chloe Tran', '555 0123'],
		['Dev Malhotra', '555 0137'],
		['Elena Rossi', '555 0142'],
		['Farid Haddad', '555 0158'],
		['Grace Kim', '555 0166'],
		['Hugo Martin', '555 0179'],
		['Ines Duarte', '555 0185'],
		['Jonas Weber', '555 0193'],
	].map(([name, phone], i) => ({ id: `c${i}`, name, phone }))

	let query = $state('')
	let selected = $state<string | null>(null)
	let called = $state('')
	let list = $state<ListPane<Contact> | null>(null)

	const q = $derived(query.trim().toLowerCase())
	const shown = $derived(q ? contacts.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q)) : contacts)
	const index = $derived(shown.findIndex((c) => c.id === selected))
</script>

<div class="flex flex-col gap-2">
	<div class="frame flex h-64 flex-col">
		<ListSearch bind:value={query} {list} listId={LIST_ID} activeIndex={index} placeholder="Search by name or number" label="Search contacts" shortcut={null} />
		<ListPane bind:this={list} items={shown} key={(c) => c.id} bind:selected label="Contacts" listId={LIST_ID} rowHeight="2.25rem" autoSelect {query} onopen={(c) => (called = c.name)}>
			{#snippet row(c)}<ListRow title={c.name} meta={c.phone} />{/snippet}
			{#snippet empty()}<EmptyState icon="lucide:search-x" title="No contacts match “{query.trim()}”" />{/snippet}
		</ListPane>
	</div>
	<p class="caption">
		Type in the field, then press ↑ ↓ and ↵ without leaving it{called ? ` (opened ${called})` : ''}. Esc clears the text; the × shows only while there is some.
		The catalog’s own search above its list is this part too, with the / key that focuses it.
	</p>
</div>

<style>
	.frame {
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
