<!-- Rule 84 broken on purpose: the row is labelled with the theme in use, so it reads "System", then "Nord Dark", then "Sepia", and never says what it does. Click it to see. -->
<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	const NAMES = ['System', 'Nord Dark', 'Sepia', 'Yin', 'Catppuccin Latte']
	let at = $state(0)
</script>

<div class="h-40 w-60 overflow-hidden rounded-lg border border-border">
	<Sidebar title="Notes">
		<SidebarSection>
			<SidebarItem icon="lucide:file-text" label="All notes" active />
		</SidebarSection>
		{#snippet footer()}
			<SidebarSection>
				<SidebarItem icon="lucide:palette" label={NAMES[at]} onclick={() => (at = (at + 1) % NAMES.length)} />
			</SidebarSection>
		{/snippet}
	</Sidebar>
</div>
