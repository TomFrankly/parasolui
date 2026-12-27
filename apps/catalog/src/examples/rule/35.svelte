<!--
  Rule 35: a hand-built sidebar with four left edges and a highlight that touches the right
  border, beside the kit Sidebar, where the title, icons, labels and footer share one edge.
-->
<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import type { IconName } from '@parasolui/ui/icon'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	const SECTIONS: { label: string; rows: { id: string; label: string; icon: IconName }[] }[] = [
		{
			label: 'Library',
			rows: [
				{ id: 'all', label: 'All notes', icon: 'lucide:layout-list' },
				{ id: 'starred', label: 'Starred', icon: 'lucide:star' },
			],
		},
		{
			label: 'Tags',
			rows: [
				{ id: 'work', label: 'Work', icon: 'lucide:hash' },
				{ id: 'home', label: 'Home', icon: 'lucide:hash' },
			],
		},
	]
	let picked = $state('all')
</script>

<Compare
	dontNote="Follow the left edge down: the title, the section labels, the icons and the avatar each start somewhere else. The highlight touches the right border, and rows sit as far apart as sections."
	okNote="Click a row. The title, labels, icons and avatar start at one x, and the highlight keeps the same inset on both sides. Rows sit closer than sections."
>
	{#snippet dont()}
		<div class="frame h-72">
			<div class="slop">
				<div class="slop-title font-semibold">Notes</div>
				<div class="slop-body">
					{#each SECTIONS as section (section.label)}
						<div class="slop-label font-medium">{section.label}</div>
						{#each section.rows as row (row.id)}
							<div class="slop-row parasol-focus-inset" role="button" tabindex="0" aria-pressed={row.id === picked} {@attach press(() => (picked = row.id))}>
								<ParasolIcon name={row.icon} class="size-4" />{row.label}
							</div>
						{/each}
					{/each}
				</div>
				<div class="slop-foot"><span class="avatar size-5 font-medium" aria-hidden="true">S</span>Sam</div>
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="frame h-72">
			<Sidebar title="Notes" label="Notes sidebar" collapsible={false}>
				{#each SECTIONS as section (section.label)}
					<SidebarSection label={section.label}>
						{#each section.rows as row (row.id)}
							<SidebarItem icon={row.icon} label={row.label} active={row.id === picked} onclick={() => (picked = row.id)} />
						{/each}
					</SidebarSection>
				{/each}
				{#snippet footer()}
					<div class="me"><span class="avatar size-5 font-medium" aria-hidden="true">S</span>Sam</div>
				{/snippet}
			</Sidebar>
		</div>
	{/snippet}
</Compare>

<style>
	.frame {
		display: flex;
		justify-content: center;
		min-width: 0;
	}
	.me,
	.slop-foot {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.avatar {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		border-radius: 50%;
		background: var(--parasol-tint-active);
		font-size: var(--parasol-type-caption);
	}
	/* Broken on purpose: every part brings its own left padding. */
	.slop {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		background: var(--sidebar);
		color: var(--sidebar-foreground);
		box-shadow: inset -1px 0 0 var(--sidebar-border);
	}
	.slop-title {
		padding: var(--parasol-space-3) var(--parasol-space-3) var(--parasol-space-2);
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.slop-body {
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: var(--parasol-space-2);
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
	}
	.slop-label {
		padding: 0 var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
	.slop-row {
		display: flex;
		align-items: center;
		flex: none;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		margin-inline-start: var(--parasol-space-2);
		padding: 0 var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		cursor: pointer;
		&:hover:not([aria-pressed='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-pressed='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.slop-foot {
		padding: var(--parasol-space-2);
		box-shadow: inset 0 1px 0 var(--sidebar-border);
	}
</style>
