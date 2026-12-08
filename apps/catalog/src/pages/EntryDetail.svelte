<!--
  One entry's page: what it is, its properties, and for a part with a demo, the part itself.
-->
<script lang="ts">
	import { DetailFields, DetailPanel, DetailSection, Prose, shellTooltip, type DetailField } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { CopyButton } from '@parasolui/ui/copy-button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Tag } from '@parasolui/ui/tag'
	import { KIT_ORIGIN, entries, familyOf, kindOf, type Entry } from '../catalog'
	import CheckSummary from '../CheckSummary.svelte'
	import ThemePreview from '../example/ThemePreview.svelte'
	import { exampleOf, hasExampleFile } from '../examples'
	import EntryLink from '../EntryLink.svelte'
	import Markdown from '../Markdown.svelte'
	import { theme } from '../theme.svelte'
	import { linkTo, soloLink } from '../ui.svelte'
	import { extras } from '../extras.svelte'
	import CheckDetail from './CheckDetail.svelte'
	import TokenDetail from './TokenDetail.svelte'

	let {
		entry,
		position,
		onprev,
		onnext,
		onback,
		onclose,
		backLabel,
		stepKeys = ['↑', '↓'],
	}: {
		entry: Entry
		position?: string
		onprev?: () => void
		onnext?: () => void
		onback?: () => void
		onclose?: () => void
		backLabel?: string
		/** The keys that step in the list beside it: ↑ ↓ in a list, ← → in a grid of specimens. */
		stepKeys?: [string, string]
	} = $props()

	const kind = $derived(kindOf(entry.kind))
	const hasFile = $derived(hasExampleFile(entry.id))
	/** Loaded when first shown (examples/index.ts): its section holds its place until then. */
	const Example = $derived(exampleOf(entry.id))
	/** Kinds that get an example file of their own (the others are drawn by their page). */
	const wantsExample = $derived(entry.kind === 'part' || entry.kind === 'rule' || entry.kind === 'flourish')
	/** Entries whose example can be opened on a page of its own (`#/solo/<id>`). */
	const solo = $derived(hasFile || (entry.kind === 'theme' && !!entry.theme))
	const importLine = $derived.by(() => {
		if (entry.kind !== 'part' || !entry.import?.startsWith('@parasolui/') || /[ ,]/.test(entry.import)) return null
		const name = entry.name.split(/[ ,(]/)[0]
		if (!/^[A-Za-z]\w*$/.test(name)) return `@import '${entry.import}';`
		return `import { ${name} } from '${entry.import}'`
	})

	const fields = $derived.by(() => {
		const f: DetailField[] = [
			{ label: 'Kind', key: 'kind' },
			{ label: 'Group', value: entry.group, key: 'group' },
		]
		if (entry.kind === 'token') {
			f.push({ label: 'Family', value: familyOf(entry.family!).label, key: 'family' }, { label: 'Tier', value: entry.tier, key: 'tier', slug: true }, { label: 'Type', value: entry.type, key: 'type' }, { label: 'Path', value: entry.path, key: 'path' }, { label: 'File', value: entry.file, key: 'file' })
			if (entry.contrast) f.push({ label: 'Contrast floor', value: `${entry.contrast.min} on ${entry.contrast.on}`, key: 'contrast' })
			if (entry.knob) f.push({ label: 'Knob', value: entry.knob, key: 'knob' })
			if (entry.derive) f.push({ label: 'Derived as', value: entry.derive, key: 'derive' })
		}
		if (entry.check) {
			f.push({ label: 'Runs on', value: entry.check.source === 'tokens' ? 'The token files, every theme' : entry.check.kit ? 'Code of apps built on @parasolui/ui' : 'Code, in any repo', key: 'runs' }, { label: 'Level', value: entry.check.level === 'warn' ? 'Warning' : 'Fails the run', key: 'level' })
			if (entry.check.source === 'code') f.push({ label: 'Lint', value: entry.check.id, key: 'lint' })
		}
		if (entry.import) f.push({ label: 'Import', value: entry.import, key: 'import' })
		if (entry.also?.length) f.push({ label: 'Also', value: entry.also.join(', '), key: 'also' })
		if (entry.state) f.push({ label: 'State', key: 'state' })
		if (entry.applies?.length) f.push({ label: 'Applies to', key: 'applies' })
		if (entry.code) f.push({ label: 'Code', value: entry.code, key: 'code' })
		if (entry.scheme) f.push({ label: 'Scheme', value: entry.scheme === 'dark' ? 'Dark' : 'Light', key: 'scheme' })
		if (entry.credit) f.push({ label: 'Credit', value: entry.credit, key: 'credit' })
		if (entry.seed) f.push({ label: 'Seed', value: entry.seed, key: 'seed' })
		if (entry.date) f.push({ label: 'Decided', value: entry.date, key: 'date' })
		f.push({ label: 'From', key: 'origin' })
		return f
	})
	/** A rule the catalog checks itself (the token checks). */
	const checked = $derived(entry.kind === 'rule' && entries.some((e) => e.kind === 'check' && e.rules?.includes(Number(entry.number))))
	const STATE_HUE = { On: 'green', Off: 'gray', Proposed: 'amber' } as const
</script>

<DetailPanel
	title={entry.name}
	subtitle={entry.number ? `${kind.one} ${entry.number}` : entry.kind === 'token' ? `${kind.one} · ${entry.tier}` : kind.one}
	{position}
	{onprev}
	{onnext}
	{onback}
	{onclose}
	{backLabel}
	{stepKeys}
>
	{#snippet actions()}
		{#if solo}
			<Button href={soloLink(entry.id)} target="_blank" rel="noopener" variant="ghost" size="icon-sm" aria-label="Open the example alone" data-testid="open-solo" {@attach shellTooltip('Open the example alone')}><ParasolIcon name="lucide:external-link" class="size-4" /></Button>
		{/if}
		<CopyButton text={linkTo(entry.id)} label="Copy a link to this entry" />
		{#if entry.kind === 'theme' && entry.theme}
			<!-- In use: the way back to following the computer's light or dark. -->
			{#if theme.choice === entry.theme}
				<Button size="sm" variant="secondary" onclick={() => theme.set('system')} data-testid="theme-system" {@attach shellTooltip('Follow the computer’s light or dark setting')}>Use System</Button>
			{:else}
				<Button size="sm" onclick={() => theme.set(entry.theme!)} data-testid="theme-use">Use this theme</Button>
			{/if}
		{/if}
	{/snippet}

	{#if entry.kind === 'token'}
		<TokenDetail {entry} />
	{:else if entry.kind !== 'rule' && entry.kind !== 'theme'}
		<!-- A theme's summary (its scheme and credit) is in its properties, so the page doesn't repeat it under the title. -->
		<Prose><Markdown text={entry.summary} inline /></Prose>
	{/if}
	{#if entry.kind === 'check'}<CheckDetail {entry} />{/if}

	{#if hasFile}
		<DetailSection title={entry.kind === 'part' ? 'Try it' : 'Example'}>
			<div class="demo">
				<!-- An example that throws shows that, and leaves the rest of the page standing. -->
				<svelte:boundary>
					{#if Example}<Example />{/if}
					{#snippet failed(error)}
						<p class="none">This example stopped with an error: {error instanceof Error ? error.message : String(error)}</p>
					{/snippet}
				</svelte:boundary>
			</div>
		</DetailSection>
	{:else if entry.kind === 'theme' && entry.theme}
		<DetailSection title="Example">
			<ThemePreview theme={entry.theme} />
		</DetailSection>
	{:else if wantsExample}
		<DetailSection title="Example">
			<p class="none">No example yet.{entry.state === 'Proposed' ? ' This flourish is proposed, not built.' : ''}</p>
		</DetailSection>
	{/if}

	{#if importLine}
		<DetailSection title="Use it">
			<div class="code"><code>{importLine}</code><CopyButton text={importLine} label="Copy the import" /></div>
		</DetailSection>
	{/if}

	{#if checked}
		<DetailSection title="Checked by">
			<CheckSummary rule={Number(entry.number)} />
		</DetailSection>
	{/if}

	{#if entry.body}
		<DetailSection title="The rule"><Markdown text={entry.body} /></DetailSection>
	{/if}
	{#if entry.explain}
		<DetailSection title="In depth"><Markdown text={entry.explain} /></DetailSection>
	{/if}

	{#if entry.ios}
		<DetailSection title="On iOS"><Prose tone="muted">{entry.ios}</Prose></DetailSection>
	{/if}

	{#if extras.current?.entry}
		{@const Extra = extras.current.entry}
		<Extra {entry} />
	{/if}

	<DetailFields {fields} title="Properties">
		{#snippet value(field)}
			{#if field.key === 'kind'}
				<Tag label={kind.one} hue={kind.hue} />
			{:else if field.key === 'state' && entry.state}
				<Tag label={entry.state} hue={STATE_HUE[entry.state]} />
			{:else if field.key === 'origin'}
				<Tag label={entry.origin} hue={entry.origin === KIT_ORIGIN ? 'gray' : 'green'} />
			{:else if field.key === 'applies'}
				<span class="tags">{#each entry.applies ?? [] as a (a)}<Tag label={a} size="sm" />{/each}</span>
			{:else}
				<span class="value">{field.value}</span>
			{/if}
		{/snippet}
	</DetailFields>
</DetailPanel>

<style>
	.demo {
		padding: var(--parasol-space-4);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
	}
	.none {
		margin: 0;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	.code {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
		font-size: var(--parasol-type-label);
	}
	.code code {
		min-width: 0;
		overflow-wrap: anywhere;
		user-select: text;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
		padding-block: var(--parasol-space-1);
	}
	.value {
		user-select: text;
	}
</style>
