<!-- GalleryPicker: pick a card style by how it looks. Type to filter; ↑ ↓ ← → move by card; Enter picks and it stays open. -->
<script lang="ts">
	import { GalleryPicker } from '@parasolui/ui/gallery-picker'
	import type { Hue } from '@parasolui/tokens/hues'

	type Look = { id: string; name: string; hue: Hue; shape: 'square' | 'round' | 'wide'; icon: string }
	const LOOKS: Look[] = [
		{ id: 'note', name: 'Note', hue: 'amber', shape: 'square', icon: 'lucide:file-text' },
		{ id: 'task', name: 'Task', hue: 'blue', shape: 'square', icon: 'lucide:square-check' },
		{ id: 'person', name: 'Person', hue: 'rose', shape: 'round', icon: 'lucide:user' },
		{ id: 'team', name: 'Team', hue: 'violet', shape: 'round', icon: 'lucide:users' },
		{ id: 'event', name: 'Event', hue: 'teal', shape: 'wide', icon: 'lucide:calendar' },
		{ id: 'trip', name: 'Trip', hue: 'green', shape: 'wide', icon: 'lucide:map' },
	]
	const groups = [
		{ id: 'pages', label: 'Pages', items: LOOKS.filter((l) => l.shape === 'square') },
		{ id: 'people', label: 'People', items: LOOKS.filter((l) => l.shape === 'round') },
		{ id: 'plans', label: 'Plans', items: LOOKS.filter((l) => l.shape === 'wide') },
	]
	let chosen = $state('task')
</script>

<div class="h-80 overflow-hidden rounded-lg border border-border bg-popover">
	<GalleryPicker label="Card style" noun={['style', 'styles']} {groups} {chosen} autofocus={false} key={(l) => l.id} name={(l) => l.name} icon={(l) => l.icon} onpick={(l) => (chosen = l.id)}>
		{#snippet preview(l)}
			<span class="flex h-12 items-center justify-center rounded-md" style:background="var(--parasol-hue-{l.hue}-tint)">
				<span class="block bg-(--dot) {l.shape === 'round' ? 'size-6 rounded-full' : l.shape === 'wide' ? 'h-4 w-12 rounded-sm' : 'size-6 rounded-sm'}" style:--dot="var(--parasol-hue-{l.hue})"></span>
			</span>
		{/snippet}
	</GalleryPicker>
</div>
