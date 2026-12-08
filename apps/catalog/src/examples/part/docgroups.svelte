<!-- DocGroups: documents in split groups. One copy of each note, so a note open in two groups updates in both. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Prose } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { DocGroups, DocLayout } from '@parasolui/ui/tab-strip'
	import { Textarea } from '@parasolui/ui/textarea'

	const notes = $state<Record<string, { title: string; text: string }>>({
		plan: { title: 'Launch plan', text: 'Ship the beta on Friday.' },
		notes: { title: 'Meeting notes', text: 'Agreed: tabs before splits.' },
		list: { title: 'Reading list', text: 'Refactoring UI, chapter 3.' },
	})
	const layout = new DocLayout<string>({
		root: { dir: 'row', sizes: [0.5, 0.5], children: [{ tabs: { open: ['plan', 'notes'] } }, { tabs: { open: ['plan', 'list'], active: 0 } }] },
	})
	const item = (id: string) => ({ label: notes[id].title, icon: 'lucide:file-text' as const })
	let inspector = $state(true)
	// hideSingle: no tab row while one document is open, as Chrome's single tab.
	const single = new DocLayout<string>({ root: { tabs: { open: ['plan'] } } })
</script>

<div class="flex flex-col gap-4">
	<Prose tone="muted">
		Launch plan is open in both groups: type in one and the other follows. Right-click a tab to split or move it, drag it onto a group's edge to
		split there, or press ⌘\ to split right. Back (<code>start</code>) and the inspector's button (<code>end</code>) show once, at the two ends of the
		top bars, however the groups are split.
	</Prose>
	<div class="frame">
		<DocGroups {layout} {item} label="Open notes" minWidth={200} testid="ex-groups">
			<!-- The area's own buttons, once: start on the top-left group's bar, end on the top-right one's. -->
			{#snippet start()}
				<Button variant="ghost" size="icon-sm" aria-label="Back" {@attach shellTooltip('Back')}><ParasolIcon name="lucide:arrow-left" /></Button>
			{/snippet}
			{#snippet end()}
				<Button variant="ghost" size="icon-sm" aria-label="Inspector" aria-pressed={inspector} onclick={() => (inspector = !inspector)} {@attach shellTooltip('Inspector')}><ParasolIcon name="lucide:panel-right" /></Button>
			{/snippet}
			{#snippet children({ doc })}
				<div class="page">
					<label class="flex flex-col gap-2">
						<span class="font-medium">{notes[doc].title}</span>
						<Textarea bind:value={notes[doc].text} rows={3} />
					</label>
				</div>
			{/snippet}
		</DocGroups>
	</div>
	<Prose tone="muted">With <code>hideSingle</code> one open document has no tab row; open a second and the row comes back.</Prose>
	<div><Button size="sm" variant="secondary" onclick={() => single.open('list', 'new')}>Open Reading list in a new tab</Button></div>
	<div class="frame short">
		<DocGroups layout={single} {item} label="Open notes" hideSingle minWidth={200} testid="ex-groups-single">
			{#snippet children({ doc })}
				<div class="page"><span class="font-medium">{notes[doc].title}</span></div>
			{/snippet}
		</DocGroups>
	</div>
</div>

<style>
	.frame {
		display: flex;
		height: calc(var(--parasol-row-h) * 9);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		overflow: hidden;
	}
	.frame.short {
		height: calc(var(--parasol-row-h) * 4);
	}
	.frame > :global(*) {
		flex: 1;
	}
	.page {
		padding: var(--parasol-space-4);
	}
</style>
