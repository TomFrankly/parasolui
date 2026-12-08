<!--
  A token's entry: its specimen, its value here and in every theme, what it's built from, and
  everything that leans on it (other tokens, kit files, rules). Each of those is a link.
-->
<script lang="ts">
	import { DetailSection, Prose } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { Input } from '@parasolui/ui/input'
	import { Tag } from '@parasolui/ui/tag'
	import { themeInfo, themes } from '@parasolui/tokens/themes'
	import { untrack } from 'svelte'
	import { specPaths } from '@parasolui/tokens/checks'
	import { per, tokenByPath, tokens, type Entry } from '../catalog'
	import { checks, hexIn } from '../checks.svelte'
	import EntryLink from '../EntryLink.svelte'
	import { draft, fileOf, fileValue, problem, reach } from '../draft.svelte'
	import { contrastOnPage, hexOf } from '../live'
	import Specimen from '../Specimen.svelte'
	import { theme } from '../theme.svelte'

	let { entry }: { entry: Entry } = $props()

	const CAP = 8
	const th = $derived(theme.shown)
	const use = $derived(`var(${entry.name})`)
	const valueIn = (t: Entry) => draft.value(t, th)
	const value = $derived(valueIn(entry))
	const edited = $derived(draft.get(entry, th) !== undefined)

	// The field: what is typed shows at once when it's a value the token can hold, and waits
	// (with the reason) when it isn't.
	let text = $state('')
	const error = $derived(text.trim() === value ? null : problem(entry, text))
	$effect(() => {
		const now = draft.value(entry, th)
		untrack(() => {
			if (text.trim() !== now) text = now
		})
	})
	function type(next: string) {
		text = next
		if (!problem(entry, next)) draft.set(entry, next, th)
	}
	/** ↑ ↓ nudge a number: a pixel, 10ms, a hundredth (Shift: ten of them). */
	function nudge(event: KeyboardEvent) {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
		const m = /^(-?(?:\d+\.?\d*|\.\d+))(px|rem|ms|s|)$/.exec(text.trim())
		if (!m) return
		event.preventDefault()
		const step = { px: 1, rem: 0.0625, ms: 10, s: 0.01, '': 0.01 }[m[2]]! * (event.shiftKey ? 10 : 1) * (event.key === 'ArrowUp' ? 1 : -1)
		type(`${Number((Number(m[1]) + step).toFixed(4))}${m[2]}`)
	}
	const scope = $derived.by(() => {
		const n = reach(entry, fileOf(entry, th)).length
		return n === 1 ? `Changes ${themeInfo[th].label} only.` : n === themes.length ? 'Changes every theme.' : `Changes the ${n} themes that share this value.`
	})
	/** What the colour well shows: the token's colour from the data and the draft (the page lags an edit behind). */
	const well = $derived(entry.type === 'color' ? (hexIn(entry.path!, th) ?? hexOf(use)) : null)
	const moves = $derived(entry.type === 'duration' || entry.type === 'cubicBezier')
	const paints = $derived(entry.type === 'color' || entry.type === 'gradient')

	/** Alias after alias, down to the token that holds the value. */
	const chain = $derived.by(() => {
		const out: Entry[] = []
		let t = entry
		for (;;) {
			const next = tokenByPath.get(per(t.aliasOf, th) ?? '')
			if (!next || out.includes(next) || next === entry) break
			out.push(next)
			t = next
		}
		return out
	})
	const parts = $derived(chain.length ? [] : (per(entry.refs, th) ?? []).map((p) => tokenByPath.get(p)).filter((t) => t !== undefined))
	const usedBy = $derived(tokens.filter((t) => per(t.refs, th)?.includes(entry.path!)))
	const files = $derived(entry.usedIn ?? [])
	/** The token checks that measure it (checks.ts): here, and where it fails in other themes. */
	const measured = $derived(entry.type === 'color' ? checks.now.filter((f) => f.token === entry.path) : [])
	const here = $derived(measured.filter((f) => f.theme === th))
	const failsHere = $derived(checks.failing.filter((f) => f.token === entry.path && f.theme === th))
	/** The pair nearest its floor. */
	const tightest = $derived(here.filter((f) => f.got !== undefined && f.min).sort((a, b) => a.got! / a.min! - b.got! / b.min!)[0])
	const failsIn = $derived([...new Set(measured.filter((f) => !f.pass && f.theme !== th).map((f) => f.theme))] as (typeof themes)[number][])
	/** Text that fails on a fill this token is part of. */
	const failsOnIt = $derived(entry.type === 'color' ? checks.failing.filter((f) => f.theme === th && f.token !== entry.path && specPaths(f.on).includes(entry.path!)) : [])
	/** A text colour no check measures: its contrast on the page. */
	const ratio = $derived(entry.type === 'color' && !here.length && entry.path!.startsWith('text.') ? (void th, void value, contrastOnPage(entry.name)) : null)

	let play = $state(0)
	let allTokens = $state(false)
	let allFiles = $state(false)
	$effect(() => {
		void entry.id
		allTokens = allFiles = false
	})
</script>

<div class="stage">
	<Specimen token={entry} {value} big {play} />
	{#if moves}<Button size="sm" variant="secondary" onclick={() => play++}>Play</Button>{/if}
</div>

{#if entry.summary}<Prose>{entry.summary}</Prose>{/if}
{#if entry.deprecated}<Prose tone="muted">An old name, kept so older code looks the same. {typeof entry.deprecated === 'string' ? entry.deprecated : ''}</Prose>{/if}

<DetailSection title="Value in {themeInfo[th].label}">
	<div class="edit">
		{#if well}
			<input class="well" type="color" value={well} aria-label="Pick a color" oninput={(e) => type(e.currentTarget.value)} />
		{/if}
		<Input class="field" value={text} aria-label="Value of {entry.name}" aria-invalid={error ? true : undefined} spellcheck="false" autocomplete="off" oninput={(e) => type(e.currentTarget.value)} onkeydown={nudge} />
		{#if edited}<Button size="sm" variant="ghost" onclick={() => draft.reset(entry, th)}>Reset</Button>{/if}
		<CopyButton text={value} label="Copy the value" />
	</div>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<Prose tone="muted">
		{edited ? `A draft: the files have ${fileValue(entry, th)}. ${scope}` : scope}
		{entry.desktop && entry.desktop !== per(entry.values, th) ? `This is its value at desktop density, as here; compact density has ${per(entry.values, th)}.` : ''}
		Type <code>{'{'}a.token.path{'}'}</code> to point it at another token.
	</Prose>
</DetailSection>

<DetailSection title="Use it">
	<div class="code"><code>{use}</code><CopyButton text={use} label="Copy the variable" /></div>
</DetailSection>

{#if here.length || failsIn.length}
	<DetailSection title="Contrast">
		{#if here.length}
			<div class="line">
				<Tag label={failsHere.length ? `${failsHere.length} of ${here.length} fail` : `All ${here.length} pass`} hue={failsHere.length ? 'red' : 'green'} size="sm" />
				<span>{failsHere.length ? `It is under its floor on ${failsHere.length === 1 ? 'one fill' : `${failsHere.length} fills`} in ${themeInfo[th].label}.` : `It keeps its floor on every fill it is checked on in ${themeInfo[th].label}.`}</span>
			</div>
			{#each failsHere.slice(0, CAP) as f (f.check + f.on)}
				<div class="pair"><code>on {f.on}</code><span class="bad">{f.detail}</span></div>
			{/each}
			{#if failsHere.length > CAP}<Prose tone="muted">And {failsHere.length - CAP} more.</Prose>{/if}
			{#if tightest && !failsHere.length}
				<div class="pair"><code>on {tightest.on}</code><span>{tightest.detail} (the closest)</span></div>
			{/if}
		{/if}
		{#if failsIn.length}
			<div class="line also">
				<span>{here.length ? 'Also fails in' : 'Fails in'}</span>
				{#each failsIn as t (t)}<Button size="sm" variant="secondary" onclick={() => theme.set(t)}>{themeInfo[t].label}</Button>{/each}
			</div>
		{/if}
	</DetailSection>
{:else if ratio}
	<DetailSection title="Contrast">
		<div class="line"><span>{ratio.toFixed(1)} to 1 on the page background</span></div>
	</DetailSection>
{/if}

{#if failsOnIt.length}
	<DetailSection title="Text that fails on it ({failsOnIt.length})">
		{#each failsOnIt.slice(0, CAP) as f (f.check + f.token + f.on)}<EntryLink id="token:{f.token}" note={f.detail} />{/each}
		{#if failsOnIt.length > CAP}<Prose tone="muted">And {failsOnIt.length - CAP} more, in Checks.</Prose>{/if}
	</DetailSection>
{/if}

{#if edited}
	<!-- What it pointed at is in the files; the draft value stands in for it. -->
{:else if chain.length}
	<DetailSection title="Points at">
		{#each chain as t (t.id)}<EntryLink id={t.id} note={t.tier} />{/each}
	</DetailSection>
{:else if parts.length}
	<DetailSection title="Built from">
		{#each parts as t (t.id)}<EntryLink id={t.id} note={valueIn(t)} />{/each}
	</DetailSection>
{/if}

<DetailSection title={usedBy.length ? `Tokens built on it (${usedBy.length})` : 'Tokens built on it'}>
	{#each allTokens ? usedBy : usedBy.slice(0, CAP) as t (t.id)}<EntryLink id={t.id} note={t.tier} />{:else}<Prose tone="muted">No other token refers to it.</Prose>{/each}
	{#if usedBy.length > CAP && !allTokens}<Button size="sm" variant="ghost" onclick={() => (allTokens = true)}>Show all {usedBy.length}</Button>{/if}
</DetailSection>

<DetailSection title={files.length ? `Kit files that name it (${files.length})` : 'Kit files that name it'}>
	{#each allFiles ? files : files.slice(0, CAP) as f (f)}<div class="file">{f}</div>{:else}<Prose tone="muted">No kit file names it directly{usedBy.length ? '; it is used through the tokens above' : ''}.</Prose>{/each}
	{#if files.length > CAP && !allFiles}<Button size="sm" variant="ghost" onclick={() => (allFiles = true)}>Show all {files.length}</Button>{/if}
</DetailSection>

{#if entry.rules?.length}
	<DetailSection title="Rules that name it">
		{#each entry.rules as n (n)}<EntryLink id="rule:{n}" />{/each}
	</DetailSection>
{/if}

<DetailSection title="In every theme">
	{#if entry.themed}
		<div class="themes">
			{#each themes as t (t)}
				<button type="button" class="theme parasol-focus-inset" aria-pressed={t === th} onclick={() => theme.set(t)}>
					{#if paints}<span class="chip" style:background={draft.get(entry, t) ?? per(entry.values, t)}></span>{/if}
					<span class="theme-name">{themeInfo[t].label}</span>
					<span class="theme-value">{draft.get(entry, t) ?? per(entry.values, t)}</span>
				</button>
			{/each}
		</div>
	{:else}
		<Prose tone="muted">The same in all {themes.length} themes.</Prose>
	{/if}
</DetailSection>

<style>
	.stage {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-4);
		padding: var(--parasol-space-4);
		margin-bottom: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px var(--border);
		& :global(.specimen) {
			flex: 1;
		}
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
		& code {
			min-width: 0;
			overflow-wrap: anywhere;
			user-select: text;
		}
	}
	.edit {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		margin-bottom: var(--parasol-space-2);
		& :global(.field) {
			flex: 1;
			font-family: var(--parasol-font-mono);
			font-size: var(--parasol-type-label);
		}
	}
	.well {
		flex: none;
		width: var(--parasol-space-8);
		height: var(--parasol-space-8);
		padding: 0;
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: none;
		cursor: pointer;
		&::-webkit-color-swatch-wrapper {
			padding: 0;
		}
		&::-webkit-color-swatch {
			border: 1px solid var(--border);
			border-radius: var(--parasol-radius-6);
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: 2px;
		}
	}
	.error {
		margin: 0 0 var(--parasol-space-2);
		font-size: var(--parasol-type-label);
		color: var(--destructive-text);
	}
	.line {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.also {
		margin-top: var(--parasol-space-2);
	}
	.pair {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-3);
		padding-block: var(--parasol-space-1);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		& code {
			min-width: 0;
			overflow-wrap: anywhere;
			user-select: text;
		}
		& span {
			flex: none;
		}
	}
	.bad {
		color: var(--destructive-text);
	}
	.file {
		padding-block: var(--parasol-space-1);
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		overflow-wrap: anywhere;
		user-select: text;
	}
	.themes {
		display: flex;
		flex-direction: column;
		margin-inline: calc(-1 * var(--parasol-space-2));
	}
	.theme {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
		&:hover:not([aria-pressed='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-pressed='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.chip {
		flex: none;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.theme-name {
		flex: none;
		width: 9rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.theme-value {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-label);
		color: var(--subtle-foreground);
	}
</style>
