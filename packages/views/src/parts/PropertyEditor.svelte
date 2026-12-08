<!--
  Edit property (Notion's): one property's settings, the same in a popover (PropertyPopover: a
  column's header menu, a page's property name) and as a page of the view's settings (View settings
  › Properties › the property). Its name, type and description; what its type has of its own
  (a choice's options and their colors, a number's format, decimal places and unit, a date's
  format and clock, a relation's database, Limit and "Show on <database>", a person's Limit, a
  formula's Edit formula); whether it shows in this view; then Duplicate property and Delete
  property.

  One left edge and one right edge (nitpick qoqxy2dq7l): every label, field box, picker and switch
  starts and ends at the content's edges; the type icon sits inside the name field, so the name's
  box lines up with Description's. Groups and default…, Duplicate property and Delete property are
  menu rows: their icons and text start at the same edge, and only their hover fill reaches past it
  (by --dvpe-bleed, less than the popover's and the settings panel's padding), so nothing is wider
  than the space it's in and nothing scrolls sideways.

  Every change goes straight to the source, through its optional methods (updateField, setType,
  setFormula, relationTargets, setReverse, duplicateField, removeField): a source without one
  hides that control, so it works on any source. Delete property goes through vm.deleteProperty:
  at once with Undo where the source can undo it (rule 97), else PropertyPopover's dialog asks.
-->
<script lang="ts">
	import * as Popover from '@parasolui/ui/popover'
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { HuePicker } from '@parasolui/ui/hue-picker'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { SettingRow, shellTooltip } from '@parasolui/ui/desktop'
	import { HUES, type Hue } from '@parasolui/tokens/hues'
	import { isUnlisted, type Choice, type DateFormat, type Field, type NumberFormat, type RelationTarget, type TimeFormat } from '../core/model'
	import { UNIT_GROUPS, unitPatch } from '../core/units'
	import { newId, orderedFields, setHidden } from '../core/view'
	import type { ViewModel } from '../view-model.svelte'
	import { isChoice, type AddChoice } from './field-ui'
	import { panelField, quietIcon } from './button-looks'
	import PanelPick from '../toolbar/PanelPick.svelte'

	let {
		vm,
		field: fieldId,
		inView = true,
		ondone,
	}: {
		vm: ViewModel
		/** The property's id. */
		field: string
		/** A view is in context: offer "Show in this view". */
		inView?: boolean
		/** The property is gone (deleted) or the editor hands over to another (Edit formula, Edit options): close it. */
		ondone?: () => void
	} = $props()

	const s = $derived(vm.source)
	const f = $derived(vm.field(fieldId))
	const can = $derived(!!s.can.editFields && !!s.updateField)
	/** A formula property: only shows its formula (no typed values). */
	const isFormula = $derived(!!f && f.formula !== undefined && !!f.readOnly)
	const isPerson = $derived(!!f && f.type === 'ref' && f.refKinds?.length === 1 && f.refKinds[0] === 'person')
	const isRelation = $derived(!!f && f.type === 'ref' && !isPerson)
	const targets = $derived<RelationTarget[]>(isRelation ? (s.relationTargets?.() ?? []) : [])
	const target = $derived(f?.refKinds?.length === 1 ? targets.find((t) => t.kind === f.refKinds![0]) : undefined)
	const self = $derived(targets.find((t) => t.self))

	// The name field follows the property unless it's being typed in.
	let name = $state('')
	let typing = false
	$effect(() => {
		const n = f?.name ?? ''
		if (!typing) name = n
	})
	function commitName() {
		typing = false
		const n = name.trim()
		if (f && n && n !== f.name) s.updateField?.(f.id, { name: n })
		else name = f?.name ?? ''
	}
	let description = $state('')
	let typingDesc = false
	$effect(() => {
		const d = f?.description ?? ''
		if (!typingDesc) description = d
	})
	function commitDescription() {
		typingDesc = false
		const d = description.trim()
		if (f && d !== (f.description ?? '')) s.updateField?.(f.id, { description: d || undefined })
	}

	// Type: the kit's list (Parasol UI's types, then the app's kinds). A formula property shows as Formula
	// and can be changed back to any other type (it then holds typed values again).
	const FORMULA_KEY = 'formula'
	const formulaChoice = $derived(vm.addChoices.find((c) => c.kind?.id === FORMULA_KEY))
	const typeLabel = $derived(f ? (isFormula ? (formulaChoice?.label ?? 'Formula') : vm.typeOf(f).label) : '')
	const typeIcon = $derived<IconName>(f ? (isFormula ? (formulaChoice?.icon ?? 'lucide:sigma') : vm.icon({ ...f, computed: undefined })) : 'lucide:type')
	const typeIs = (c: AddChoice) => (!f ? false : isFormula ? c.kind?.id === FORMULA_KEY : c.kind?.id !== FORMULA_KEY && isChoice(c, f, vm.kinds))
	function pickType(c: AddChoice) {
		if (!f || typeIs(c)) return
		if (isFormula && c.kind?.id !== FORMULA_KEY) {
			// Back from a formula: the formula goes, then the type is set (in one step where the source has them).
			const run = () => {
				s.setFormula?.(f.id, undefined)
				if (c.kind || c.type !== 'text') vm.setType(f.id, c)
			}
			if (s.transact) s.transact('Change type', run)
			else run()
			return
		}
		vm.setType(f.id, c)
	}
	const canType = $derived(!!f && can && !f.primary && (!f.readOnly || isFormula) && !f.computed && !f.pageCover && !f.pageIcon && !isUnlisted(f))

	// Options (choice, multi): rename, color, add, remove; groups and the default in the full editor.
	const options = $derived(f?.options ?? [])
	const setOptions = (list: Choice[]) => f && s.updateField?.(f.id, { options: list })
	function renameOption(o: Choice, label: string) {
		const l = label.trim()
		if (!l || l === o.label) return
		setOptions(options.map((x) => (x.id === o.id ? { ...x, label: l } : x)))
	}
	const recolor = (o: Choice, hue: Hue) => setOptions(options.map((x) => (x.id === o.id ? { ...x, hue } : x)))
	const removeOption = (o: Choice) => setOptions(options.filter((x) => x.id !== o.id))
	let newOption = $state('')
	function addOption() {
		const l = newOption.trim()
		newOption = ''
		if (!l || options.some((o) => o.label.toLowerCase() === l.toLowerCase())) return
		setOptions([...options, { id: newId('opt'), label: l, hue: HUES.find((h) => !options.some((x) => x.hue === h)) ?? 'gray' }])
	}

	// Number: format, decimal places, unit.
	type Pick<T> = { id: T; label: string }
	const NUMBER_FORMATS: Pick<NumberFormat>[] = [
		{ id: 'commas', label: 'Number with commas' },
		{ id: 'plain', label: 'Number' },
	]
	const DECIMALS: Pick<string>[] = [{ id: '', label: 'Default' }, ...[0, 1, 2, 3, 4].map((n) => ({ id: String(n), label: n === 0 ? '0 (1)' : `${n} (1.${'0'.repeat(n)})` }))]
	const UNITS: Pick<string>[] = [{ id: '', label: 'None' }, ...UNIT_GROUPS.flatMap((g) => g.units.map((u) => ({ id: u, label: u })))]
	let customUnit = $state('')
	$effect(() => {
		customUnit = f?.unit && !UNITS.some((u) => u.id === f.unit) ? f.unit : ''
	})

	// Date: format and clock.
	const DATE_FORMATS: Pick<DateFormat>[] = [
		{ id: 'full', label: 'Full date' },
		{ id: 'mdy', label: 'Month/Day/Year' },
		{ id: 'dmy', label: 'Day/Month/Year' },
		{ id: 'ymd', label: 'Year/Month/Day' },
		{ id: 'relative', label: 'Relative' },
	]
	const TIME_FORMATS: Pick<'' | TimeFormat>[] = [
		{ id: '', label: 'Default' },
		{ id: '12h', label: '12 hour' },
		{ id: '24h', label: '24 hour' },
	]

	// Relation and person: Limit; a relation's database and its other side.
	const LIMITS = $derived<Pick<'one' | 'many'>[]>([
		{ id: 'one', label: isPerson ? '1 person' : '1 page' },
		{ id: 'many', label: 'No limit' },
	])
	function pickTarget(t: RelationTarget) {
		if (!f || f.refKinds?.length === 1 && f.refKinds[0] === t.kind) return
		s.updateField?.(f.id, { refKinds: [t.kind] })
	}
	/** The other side's name: what it's called now, or what turning it on would call it. */
	let reverseName = $state('')
	let typingReverse = false
	$effect(() => {
		const n = f?.reverse?.name ?? self?.name ?? ''
		if (!typingReverse) reverseName = n
	})
	function setTwoWay(on: boolean) {
		if (!f) return
		s.setReverse?.(f.id, on ? { name: reverseName.trim() || self?.name || f.name } : null)
	}
	function commitReverseName() {
		typingReverse = false
		const n = reverseName.trim()
		if (f?.reverse && n && n !== f.reverse.name) s.setReverse?.(f.id, { name: n })
		else reverseName = f?.reverse?.name ?? self?.name ?? ''
	}
	const reverseDbName = $derived(target?.name ?? f?.reverse?.db ?? 'the related database')

	// In this view.
	const pref = $derived(f ? orderedFields(vm.view, s.fields).find((x) => x.field.id === f.id) : undefined)
	const shown = $derived(!pref?.hidden)

	// Duplicate and Delete.
	function duplicate() {
		if (!f || !s.duplicateField) return
		const id = s.duplicateField(f.id)
		if (id) vm.tell(`Duplicated ${f.name}`)
	}
	function remove() {
		if (!f) return
		// Gone at once (with Undo) closes the editor; a question leaves it open behind the dialog.
		if (vm.deleteProperty(f.id)) ondone?.()
	}
</script>

{#snippet hueButton(o: Choice)}
	<Popover.Root>
		<Popover.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-xs" aria-label="Color of {o.label}" data-testid="prop-option-color-{o.id}" {@attach shellTooltip({ text: 'Color' })}>
					<span class="dvpe-dot" style:background="var(--parasol-hue-{o.hue ?? 'gray'})"></span>
				</Button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content align="start" class="w-auto p-2">
			<HuePicker label="Color of {o.label}" value={(o.hue ?? 'gray') as Hue} onchange={(h) => recolor(o, h)} />
		</Popover.Content>
	</Popover.Root>
{/snippet}

{#if f}
	<div class="dvpe" data-testid="property-editor" data-field={f.id}>
		<div class="dvpe-name">
			<ParasolIcon name={typeIcon} class="dvpe-name-icon size-4 text-muted-foreground" />
			<Input
				bind:value={name}
				class="{panelField} dvpe-name-field min-w-0"
				aria-label="Property name"
				placeholder="Name"
				disabled={!can}
				oninput={() => (typing = true)}
				onblur={commitName}
				onkeydown={(e) => {
					if (e.key === 'Enter') (e.preventDefault(), commitName())
				}}
				data-testid="prop-name"
			/>
		</div>

		{#if canType}
			<SettingRow size="sm" label="Type">
				<PanelPick items={vm.addChoices} key={(c: AddChoice) => c.key} label={(c: AddChoice) => c.label} icon={(c: AddChoice) => c.icon} selected={typeIs} onSelect={pickType} search={false} listLabel="Property types" align="end" listClass="w-44" name="Type" value={typeLabel} valueIcon={typeIcon} testid="prop-type" itemTestid={(c: AddChoice) => `prop-type-${c.kind ? `kind-${c.kind.id}` : c.type}`} />
			</SettingRow>
		{:else}
			<SettingRow size="sm" label="Type"><span class="dvpe-value"><ParasolIcon name={typeIcon} class="size-3.5" />{typeLabel}</span></SettingRow>
		{/if}

		{#if can}
			<div class="dvpe-block">
				<label class="dvpe-label" for="dvpe-desc-{f.id}">Description</label>
				<Input
					id="dvpe-desc-{f.id}"
					bind:value={description}
					class={panelField}
					placeholder="What it’s for"
					oninput={() => (typingDesc = true)}
					onblur={commitDescription}
					onkeydown={(e) => {
						if (e.key === 'Enter') (e.preventDefault(), commitDescription())
					}}
					data-testid="prop-description"
				/>
			</div>
		{/if}

		{#if can && (f.type === 'choice' || f.type === 'multi') && !isFormula}
			<div class="dvpe-block" data-testid="prop-options">
				<div class="dvpe-label">Options</div>
				{#each options as o (o.id)}
					<div class="dvpe-option" data-option={o.id}>
						{@render hueButton(o)}
						<Input value={o.label} class="{panelField} min-w-0" aria-label="Option name" onchange={(e) => renameOption(o, e.currentTarget.value)} data-testid="prop-option-{o.id}" />
						<Button variant="ghost" size="icon-xs" class={quietIcon} aria-label="Remove {o.label}" onclick={() => removeOption(o)} data-testid="prop-option-remove-{o.id}" {@attach shellTooltip({ text: 'Remove' })}><ParasolIcon name="lucide:x" /></Button>
					</div>
				{/each}
				<div class="dvpe-option">
					<span class="dvpe-plus"><ParasolIcon name="lucide:plus" class="size-3" /></span>
					<Input
						bind:value={newOption}
						class="{panelField} min-w-0"
						placeholder="Add an option"
						aria-label="Add an option"
						onkeydown={(e) => {
							if (e.key === 'Enter') (e.preventDefault(), addOption())
						}}
						onblur={addOption}
						data-testid="prop-option-new"
					/>
				</div>
				{#if vm.canEditOptions(f)}
					<button type="button" class="dvpe-row parasol-focus-inset" onclick={() => (vm.editOptions(f.id), ondone?.())} data-testid="prop-option-groups"><ParasolIcon name="lucide:tags" />Groups and default…</button>
				{/if}
			</div>
		{/if}

		{#if can && f.type === 'number' && !isFormula}
			<SettingRow size="sm" label="Number format">
				<PanelPick items={NUMBER_FORMATS} key={(o: Pick<NumberFormat>) => o.id} label={(o: Pick<NumberFormat>) => o.label} selected={(o: Pick<NumberFormat>) => o.id === (f.numberFormat ?? 'commas')} onSelect={(o: Pick<NumberFormat>) => s.updateField?.(f.id, { numberFormat: o.id === 'commas' ? undefined : o.id })} search={false} listLabel="Number format" align="end" listClass="w-48" name="Number format" value={NUMBER_FORMATS.find((o) => o.id === (f.numberFormat ?? 'commas'))!.label} testid="prop-number-format" itemTestid={(o: Pick<NumberFormat>) => `prop-number-format-${o.id}`} />
			</SettingRow>
			<SettingRow size="sm" label="Decimal places">
				<PanelPick items={DECIMALS} key={(o: Pick<string>) => o.id} label={(o: Pick<string>) => o.label} selected={(o: Pick<string>) => o.id === (f.decimals === undefined ? '' : String(f.decimals))} onSelect={(o: Pick<string>) => s.updateField?.(f.id, { decimals: o.id === '' ? undefined : Number(o.id) })} search={false} listLabel="Decimal places" align="end" listClass="w-40" name="Decimal places" value={f.decimals === undefined ? 'Default' : String(f.decimals)} testid="prop-decimals" itemTestid={(o: Pick<string>) => `prop-decimals-${o.id || 'default'}`} />
			</SettingRow>
			<SettingRow size="sm" label="Unit">
				<PanelPick items={UNITS} key={(o: Pick<string>) => o.id} label={(o: Pick<string>) => o.label} selected={(o: Pick<string>) => o.id === (f.unit ?? '')} onSelect={(o: Pick<string>) => s.updateField?.(f.id, unitPatch(o.id || undefined))} listLabel="Unit" placeholder="Find a unit" align="end" listClass="w-40" name="Unit" value={f.unit ?? 'None'} testid="prop-unit" itemTestid={(o: Pick<string>) => `prop-unit-${o.id || 'none'}`} />
			</SettingRow>
			<SettingRow size="sm" label="Custom unit">
				<Input bind:value={customUnit} class="{panelField} w-24" placeholder="km, pts" aria-label="Custom unit" onchange={() => s.updateField?.(f.id, unitPatch(customUnit || undefined))} data-testid="prop-unit-custom" />
			</SettingRow>
		{/if}

		{#if can && f.type === 'date' && !isFormula}
			<SettingRow size="sm" label="Date format">
				<PanelPick items={DATE_FORMATS} key={(o: Pick<DateFormat>) => o.id} label={(o: Pick<DateFormat>) => o.label} selected={(o: Pick<DateFormat>) => o.id === (f.dateFormat ?? 'full')} onSelect={(o: Pick<DateFormat>) => s.updateField?.(f.id, { dateFormat: o.id === 'full' ? undefined : o.id })} search={false} listLabel="Date format" align="end" listClass="w-44" name="Date format" value={DATE_FORMATS.find((o) => o.id === (f.dateFormat ?? 'full'))!.label} testid="prop-date-format" itemTestid={(o: Pick<DateFormat>) => `prop-date-format-${o.id}`} />
			</SettingRow>
			<SettingRow size="sm" label="Time format">
				<PanelPick items={TIME_FORMATS} key={(o: Pick<'' | TimeFormat>) => o.id} label={(o: Pick<'' | TimeFormat>) => o.label} selected={(o: Pick<'' | TimeFormat>) => o.id === (f.timeFormat ?? '')} onSelect={(o: Pick<'' | TimeFormat>) => s.updateField?.(f.id, { timeFormat: o.id || undefined })} search={false} listLabel="Time format" align="end" listClass="w-36" name="Time format" value={TIME_FORMATS.find((o) => o.id === (f.timeFormat ?? ''))!.label} testid="prop-time-format" itemTestid={(o: Pick<'' | TimeFormat>) => `prop-time-format-${o.id || 'default'}`} />
			</SettingRow>
		{/if}

		{#if can && isRelation}
			<SettingRow size="sm" label="Related to">
				{#if s.relationTargets && targets.length}
					<PanelPick items={targets} key={(t: RelationTarget) => t.kind} label={(t: RelationTarget) => t.name} icon={(t: RelationTarget) => (t.icon as IconName | undefined) ?? 'lucide:database'} selected={(t: RelationTarget) => t.kind === target?.kind} onSelect={pickTarget} placeholder="Find a database" search={targets.length > 8} listLabel="Related to" align="end" listClass="w-48" name="Related to" value={target?.name ?? 'Any'} testid="prop-related" itemTestid={(t: RelationTarget) => `prop-related-${t.kind}`} />
				{:else}
					<span class="dvpe-value">{target?.name ?? f.refKinds?.join(', ') ?? 'Any'}</span>
				{/if}
			</SettingRow>
		{/if}
		{#if can && f.type === 'ref'}
			<SettingRow size="sm" label="Limit">
				<PanelPick items={LIMITS} key={(o: Pick<'one' | 'many'>) => o.id} label={(o: Pick<'one' | 'many'>) => o.label} selected={(o: Pick<'one' | 'many'>) => o.id === (f.many ? 'many' : 'one')} onSelect={(o: Pick<'one' | 'many'>) => !!f.many !== (o.id === 'many') && s.updateField?.(f.id, { many: o.id === 'many' })} search={false} listLabel="Limit" align="end" listClass="w-36" name="Limit" value={f.many ? 'No limit' : LIMITS[0].label} testid="prop-limit" itemTestid={(o: Pick<'one' | 'many'>) => `prop-limit-${o.id}`} />
			</SettingRow>
		{/if}
		{#if can && isRelation && s.setReverse && (target || f.reverse)}
			<SettingRow size="sm" label="Show on {reverseDbName}">
				<Switch checked={!!f.reverse} onCheckedChange={setTwoWay} aria-label="Show on {reverseDbName}" data-testid="prop-two-way" />
			</SettingRow>
			{#if f.reverse}
				<div class="dvpe-block">
					<label class="dvpe-label" for="dvpe-rev-{f.id}">Name on {reverseDbName}</label>
					<Input
						id="dvpe-rev-{f.id}"
						bind:value={reverseName}
						class={panelField}
						oninput={() => (typingReverse = true)}
						onblur={commitReverseName}
						onkeydown={(e) => {
							if (e.key === 'Enter') (e.preventDefault(), commitReverseName())
						}}
						data-testid="prop-reverse-name"
					/>
				</div>
			{/if}
		{/if}

		{#if can && isFormula && s.setFormula}
			<Button variant="outline" size="sm" class="self-start" onclick={() => ((vm.formulaFor = f.id), ondone?.())} data-testid="prop-edit-formula"><ParasolIcon name="lucide:braces" class="size-3.5" />Edit formula</Button>
		{/if}

		{#if inView && !f.primary}
			<SettingRow size="sm" label="Show in this view">
				<Switch checked={shown} onCheckedChange={(v) => setHidden(vm.view, f.id, !v)} aria-label="Show in this view" data-testid="prop-shown" />
			</SettingRow>
		{/if}

		{#if can && ((s.duplicateField && !f.primary) || (s.removeField && !f.primary))}
			<div class="dvpe-actions">
				{#if s.duplicateField && !f.primary}
					<button type="button" class="dvpe-row parasol-focus-inset" onclick={duplicate} data-testid="prop-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate property</button>
				{/if}
				{#if s.removeField && !f.primary}
					<button type="button" class="dvpe-row dvpe-danger parasol-focus-inset" onclick={remove} data-testid="prop-delete"><ParasolIcon name="lucide:trash-2" />Delete property</button>
				{/if}
			</div>
		{/if}
	</div>

{/if}

<style>
	.dvpe {
		/* How far a menu row's hover fill reaches past the content edge: a menu row's own padding,
		   inside the popover's (p-2.5) and the settings panel's padding alike. */
		--dvpe-bleed: var(--parasol-menu-item-px, var(--parasol-space-1-5));
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		min-width: 0;
	}
	/* The type icon inside the name field, at the field's own text inset, so the box starts at the edge. */
	.dvpe-name {
		position: relative;
		display: flex;
		align-items: center;
		min-width: 0;
		padding-bottom: var(--parasol-space-1);
	}
	.dvpe-name :global(.dvpe-name-icon) {
		position: absolute;
		inset-inline-start: var(--parasol-space-2);
		top: calc(50% - var(--parasol-space-0-5));
		translate: 0 -50%;
		pointer-events: none;
	}
	.dvpe-name :global(.dvpe-name-field) {
		padding-inline-start: calc(var(--parasol-space-2) + var(--parasol-space-4) + var(--parasol-space-1-5));
	}
	.dvpe-block {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-1) 0;
	}
	.dvpe-label {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.dvpe-value {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		color: var(--muted-foreground);
	}
	.dvpe-option {
		/* The color button and the + are 24px boxes around a 12px mark: pulled out by the difference,
		   so the marks start at the edge (their hover fill reaching past it, as a menu row's does) and
		   the × ends at it. */
		--dvpe-mark-pull: calc((var(--parasol-space-3) - var(--parasol-space-6)) / 2);
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
	}
	.dvpe-option > :global(:first-child) {
		flex: none;
		margin-inline-start: var(--dvpe-mark-pull);
	}
	.dvpe-option > :global(:last-child:not(:first-child):is(button)) {
		flex: none;
		margin-inline-end: var(--dvpe-mark-pull);
	}
	.dvpe-plus {
		display: grid;
		place-items: center;
		width: var(--parasol-space-6);
		color: var(--muted-foreground);
	}
	/* A setting's name takes the room it needs, not a fixed 8em, so a long value ("Number with
	   commas") stays on the name's line in a popover this narrow; a name and value too wide for one
	   line still put the value under it. */
	.dvpe :global(.parasol-setting-label) {
		flex-basis: auto;
	}
	.dvpe-dot {
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border-radius: var(--parasol-radius-full);
	}
	.dvpe-actions {
		display: flex;
		flex-direction: column;
		margin-top: var(--parasol-space-1);
		padding-top: var(--parasol-space-1);
		border-top: 1px solid var(--border);
	}
	/* A menu row (the kit's menu item sizes): icon and text at the content edge, its hover fill
	   reaching --dvpe-bleed past it on both sides. */
	.dvpe-row {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: var(--parasol-menu-item-gap, var(--parasol-space-2));
		width: calc(100% + 2 * var(--dvpe-bleed));
		min-height: var(--parasol-menu-item-h, var(--parasol-space-7));
		margin-inline: calc(-1 * var(--dvpe-bleed));
		padding: 0 var(--dvpe-bleed);
		border: 0;
		border-radius: var(--parasol-menu-item-radius, var(--parasol-radius-6));
		background: transparent;
		color: var(--muted-foreground);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.dvpe-row :global(svg) {
		flex: none;
		width: var(--parasol-menu-icon, var(--parasol-space-3-5));
		height: var(--parasol-menu-icon, var(--parasol-space-3-5));
	}
	.dvpe-row:hover {
		background: var(--parasol-tint-hover);
		color: var(--foreground);
	}
	.dvpe-row.dvpe-danger:hover {
		color: var(--destructive-text);
	}
</style>
