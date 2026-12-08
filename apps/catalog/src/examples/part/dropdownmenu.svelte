<!-- DropdownMenu: actions with icons and shortcuts, a checkbox row, a radio group and a destructive row; a long menu you type to filter, a short one picked with number keys, and a submenu; a settings menu whose submenu rows show their current value and whose on/off settings are switch rows. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	let pinned = $state(false)
	let sort = $state('date')
	let last = $state('nothing yet')
	let names = $state('always')
	let nameStyle = $state('bracket')
	let bold = $state(true)
	let colored = $state(false)
	let captions = $state(true)
	const whens = [
		{ value: 'always', label: 'Always' },
		{ value: 'change', label: 'When the speaker changes' },
		{ value: 'off', label: 'Off' },
	]
	const styles = [
		{ value: 'bracket', label: '[NAME]' },
		{ value: 'colon', label: 'NAME:' },
	]
	const whenLabel = $derived(whens.find((w) => w.value === names)?.label ?? '')
	const styleLabel = $derived(styles.find((s) => s.value === nameStyle)?.label ?? '')
	const fonts = ['Arial', 'Avenir', 'Baskerville', 'Futura', 'Georgia', 'Gill Sans', 'Helvetica', 'Menlo', 'Optima', 'Palatino', 'Times New Roman', 'Verdana']
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-3">
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:ellipsis" />Flow</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content>
				<DropdownMenu.Item onSelect={() => (last = 'Rename')}>
					<ParasolIcon name="lucide:pencil" />Rename
					<DropdownMenu.Shortcut keys="F2" />
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => (last = 'Duplicate')}>
					<ParasolIcon name="lucide:copy" />Duplicate
					<DropdownMenu.Shortcut keys="⌘D" />
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.CheckboxItem bind:checked={pinned}>Pinned to the top</DropdownMenu.CheckboxItem>
				<DropdownMenu.Separator />
				<DropdownMenu.RadioGroup bind:value={sort}>
					<DropdownMenu.GroupHeading>Sort captures by</DropdownMenu.GroupHeading>
					<DropdownMenu.RadioItem value="date">Date</DropdownMenu.RadioItem>
					<DropdownMenu.RadioItem value="title">Title</DropdownMenu.RadioItem>
					<DropdownMenu.RadioItem value="site">Site</DropdownMenu.RadioItem>
				</DropdownMenu.RadioGroup>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={() => (last = 'Delete')}>
					<ParasolIcon name="lucide:trash-2" />Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary">Font</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content filterable>
				{#each fonts as font (font)}
					<DropdownMenu.Item onSelect={() => (last = font)}>{font}</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary">Export</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content quickPick>
				<DropdownMenu.Item onSelect={() => (last = 'Markdown')}>Markdown</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => (last = 'PDF')}>PDF</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => (last = 'HTML')}>HTML</DropdownMenu.Item>
				<DropdownMenu.Sub>
					<DropdownMenu.SubTrigger>More formats</DropdownMenu.SubTrigger>
					<DropdownMenu.SubContent>
						<DropdownMenu.Item onSelect={() => (last = 'Plain text')}>Plain text</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={() => (last = 'Word')}>Word</DropdownMenu.Item>
					</DropdownMenu.SubContent>
				</DropdownMenu.Sub>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:settings-2" />Caption options</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content class="w-64">
				<DropdownMenu.Sub>
					<DropdownMenu.SubTrigger value={whenLabel}>Speaker names</DropdownMenu.SubTrigger>
					<DropdownMenu.SubContent class="w-56">
						<DropdownMenu.RadioGroup bind:value={names}>
							{#each whens as w (w.value)}
								<DropdownMenu.RadioItem value={w.value} closeOnSelect={false}>{w.label}</DropdownMenu.RadioItem>
							{/each}
						</DropdownMenu.RadioGroup>
					</DropdownMenu.SubContent>
				</DropdownMenu.Sub>
				<DropdownMenu.Sub>
					<DropdownMenu.SubTrigger disabled={names === 'off'}>
						Name style
						{#snippet value()}<code class="sample">{styleLabel}</code>{/snippet}
					</DropdownMenu.SubTrigger>
					<DropdownMenu.SubContent>
						<DropdownMenu.RadioGroup bind:value={nameStyle}>
							{#each styles as st (st.value)}
								<DropdownMenu.RadioItem value={st.value} closeOnSelect={false}><code class="sample">{st.label}</code></DropdownMenu.RadioItem>
							{/each}
						</DropdownMenu.RadioGroup>
					</DropdownMenu.SubContent>
				</DropdownMenu.Sub>
				<DropdownMenu.CheckboxItem bind:checked={bold} indicator="switch" disabled={names === 'off'}>Bold names</DropdownMenu.CheckboxItem>
				<DropdownMenu.CheckboxItem bind:checked={colored} indicator="switch" disabled={names === 'off'}>Names in the speaker’s color</DropdownMenu.CheckboxItem>
				<DropdownMenu.Separator />
				<DropdownMenu.CheckboxItem bind:checked={captions} indicator="switch"><ParasolIcon name="lucide:captions" />Show captions</DropdownMenu.CheckboxItem>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<span class="readout">Last action: {last}. {pinned ? 'Pinned' : 'Not pinned'}, sorted by {sort}.</span>
	</div>
	<p class="caption">Open it and pick a row, with the pointer or ↑ ↓ and ↵. An action closes the menu; the checkbox and the sort rows keep it open so you can set several. In Font, type to filter its 12 rows; in Export, press 1, 2 or 3. A submenu with no room beside its row opens below it. In Caption options, each submenu row shows its current value before the chevron (<code>SubTrigger value</code>, text or a snippet), and the on/off settings are switch rows (<code>CheckboxItem indicator="switch"</code>) that flip without closing the menu.</p>
</div>

<style>
	.sample {
		font-family: var(--parasol-font-mono);
	}
	.readout {
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
