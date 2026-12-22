<!-- DropdownMenu: actions with icons and shortcuts, a checkbox row, a radio group and a destructive row; a radio group whose rows start with an avatar; a long menu you type to filter, a short one picked with number keys, and a submenu; a settings menu whose submenu rows show their current value and whose on/off settings are switch rows. -->
<script module lang="ts">
	// Below the phone breakpoint its menus are phone-sheet.css's sheets.
	export const also = ['part:phone-sheet-css']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'

	let pinned = $state(false)
	let sort = $state('date')
	let last = $state('nothing yet')
	let names = $state('always')
	let nameStyle = $state('bracket')
	let bold = $state(true)
	let colored = $state(false)
	let captions = $state(true)
	let space = $state('design')
	const spaces = [
		{ value: 'design', label: 'Design team', hue: 'violet' },
		{ value: 'home', label: 'Home', hue: 'green' },
	]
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
			<DropdownMenu.Content class="min-w-64">
				<DropdownMenu.Sub>
					<DropdownMenu.SubTrigger value={whenLabel}>Speaker names</DropdownMenu.SubTrigger>
					<DropdownMenu.SubContent class="min-w-56">
						<DropdownMenu.RadioGroup bind:value={names}>
							{#each whens as w (w.value)}
								<DropdownMenu.RadioItem value={w.value}>{w.label}</DropdownMenu.RadioItem>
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
								<DropdownMenu.RadioItem value={st.value}><code class="sample">{st.label}</code></DropdownMenu.RadioItem>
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
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary">Workspace</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content>
				<DropdownMenu.RadioGroup bind:value={space}>
					{#each spaces as w (w.value)}
						<!-- An avatar marked data-menu-icon is the row's icon: its name lines up with New workspace's. -->
						<DropdownMenu.RadioItem value={w.value}><span class="avatar" data-menu-icon style:--hue="var(--parasol-hue-{w.hue})" aria-hidden="true">{w.label[0]}</span>{w.label}</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
				<DropdownMenu.Separator />
				<DropdownMenu.Item onSelect={() => (last = 'New workspace')}><ParasolIcon name="lucide:plus" />New workspace</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<span class="readout">Last action: {last}. {pinned ? 'Pinned' : 'Not pinned'}, sorted by {sort}.</span>
	</div>
	<p class="caption">Open it and pick a row, with the pointer or ↑ ↓ and ↵. An action closes the menu; the checkbox and the sort rows keep it open so you can set several. In Workspace, each row starts with an avatar marked <code>data-menu-icon</code>, which counts as the row's icon, so its name lines up with New workspace's. In Font, type to filter its 12 rows; in Export, press 1, 2 or 3. A submenu with no room beside its row opens below it. In Caption options, each submenu row shows its current value before the chevron (<code>SubTrigger value</code>, text or a snippet), and the on/off settings are switch rows (<code>CheckboxItem indicator="switch"</code>) that flip without closing the menu.</p>
</div>

<style>
	.sample {
		font-family: var(--parasol-font-mono);
	}
	.avatar {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: var(--parasol-menu-icon);
		height: var(--parasol-menu-icon);
		border-radius: var(--parasol-radius-full);
		background: var(--hue);
		color: var(--background);
		font-size: var(--parasol-type-caption);
		font-weight: var(--parasol-font-weight-semibold);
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
