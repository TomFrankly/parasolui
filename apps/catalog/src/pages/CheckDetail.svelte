<!--
  A check's entry: whether it holds right now, the rules it enforces, what fails (a token check:
  the pairs, with the draft; a lint: the places in this repo's code), and how to run it here or
  against another repo.
-->
<script lang="ts">
	import { DetailSection, Prose, StatusBadge } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import type { Entry } from '../catalog'
	import { checks, hexIn, statusLine, statusOf, themesOf } from '../checks.svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import EntryLink from '../EntryLink.svelte'
	import { theme } from '../theme.svelte'

	let { entry }: { entry: Entry } = $props()

	const CAP = 12
	const info = $derived(entry.check!)
	const status = $derived(statusOf(entry))
	const ofTokens = $derived(info.source === 'tokens')
	const pairs = $derived(ofTokens ? checks.failing.filter((f) => f.check === info.id) : [])
	const fromDraft = $derived(ofTokens ? checks.broken.filter((f) => f.check === info.id).length : 0)
	const lint = $derived(ofTokens ? undefined : checks.code.byLint[info.id])
	const failing = $derived(lint?.failing ?? [])
	const baselined = $derived(lint?.baselined ?? [])
	const command = $derived(ofTokens ? 'npm run check:rules' : `parasol-check --lint ${info.id}`)
	const elsewhere = $derived(`parasol-check path/to/repo --lint ${info.id}`)

	let all = $state(false)
	$effect(() => {
		void entry.id
		all = false
		if (!ofTokens) void checks.refresh()
	})
	/** A token check's example: the pairs nearest their floor in the theme on screen, drawn. */
	const nearest = $derived(
		ofTokens
			? checks.now
					.filter((f) => f.check === info.id && f.theme === theme.shown && f.got !== undefined && f.min !== undefined && hexIn(f.token, f.theme) && hexIn(f.on, f.theme))
					.sort((a, b) => a.got! / a.min! - b.got! / b.min!)
					.filter((f, i, all) => all.findIndex((x) => x.token === f.token) === i)
					.slice(0, 4)
			: [],
	)
	const byFile = (places: typeof failing) => [...Map.groupBy(places, (p) => p.file)]
</script>

<div class="stage">
	<StatusBadge tone={status.tone} label={status.label} />
	<span>
		{statusLine(entry)}{ofTokens && pairs.length ? `, in ${themesOf(pairs)}` : ''}.
		{fromDraft ? `${fromDraft === pairs.length ? 'All' : fromDraft.toLocaleString()} from the draft.` : ''}
	</span>
</div>

{#if entry.sample}
	<DetailSection title="Example">
		<div class="sample">
			<figure data-side="bad">
				<figcaption class="font-medium"><ParasolIcon name="lucide:circle-x" class="size-4" />Flagged<span class="font-normal">{entry.sample.file}</span></figcaption>
				<pre class="leading-normal"><code>{entry.sample.bad}</code></pre>
			</figure>
			<figure data-side="good">
				<figcaption class="font-medium"><ParasolIcon name="lucide:circle-check" class="size-4" />Passes</figcaption>
				<pre class="leading-normal"><code>{entry.sample.good}</code></pre>
			</figure>
		</div>
		<Prose tone="muted">The check’s own tests run it over both, so this is what it really catches.</Prose>
	</DetailSection>
{:else if nearest.length}
	<DetailSection title="Example">
		<div class="pairs grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
			{#each nearest as f (f.token + f.on)}
				<div class="swatch" style:background={hexIn(f.on, f.theme)} style:color={hexIn(f.token, f.theme)}>
					<span class="aa font-semibold">Aa</span>
					<span class="ratio">{f.got!.toFixed(2)} : 1</span>
					<span class="names">{f.token} on {f.on} · needs {f.min}</span>
				</div>
			{/each}
		</div>
		<Prose tone="muted">The pairs nearest their floor in {themeInfo[theme.shown].label}, drawn in their own colours. Change the theme and they follow.</Prose>
	</DetailSection>
{/if}

{#if info.anyRepo}
	<DetailSection title="In a repo that doesn’t use the kit"><Prose tone="muted">{info.anyRepo}</Prose></DetailSection>
{/if}

<DetailSection title={entry.rules?.length === 1 ? 'The rule it enforces' : 'The rules it enforces'}>
	{#each entry.rules ?? [] as n (n)}<EntryLink id="rule:{n}" />{/each}
</DetailSection>

{#if ofTokens && pairs.length}
	<DetailSection title="Failing ({pairs.length.toLocaleString()})">
		{#each all ? pairs : pairs.slice(0, CAP) as f (f.theme + f.token + f.on)}
			<div class="pair">
				<EntryLink id="token:{f.token}" note="on {f.on} · {f.detail}" />
				{#if f.theme !== theme.shown}<Button size="sm" variant="ghost" onclick={() => theme.set(f.theme as Theme)}>{themeInfo[f.theme as Theme].label}</Button>{/if}
			</div>
		{/each}
		{#if pairs.length > CAP && !all}<Button size="sm" variant="ghost" onclick={() => (all = true)}>Show all {pairs.length.toLocaleString()}</Button>{/if}
	</DetailSection>
{/if}

{#if failing.length}
	<DetailSection title="New in this repo ({failing.length})">
		{#each byFile(failing) as [file, places] (file)}
			<div class="file">{file}</div>
			{#each places as p (p.line + p.what)}<div class="place"><span class="at">{p.line}</span><code>{p.what}</code></div>{/each}
		{/each}
	</DetailSection>
{/if}

{#if baselined.length}
	<DetailSection title="In the baseline ({baselined.length})">
		<Prose tone="muted">What the repo had when the check started. A file may not go over its count, and the counts only go down.</Prose>
		{#each all ? byFile(baselined) : byFile(baselined).slice(0, CAP) as [file, places] (file)}
			<div class="file">{file}<span class="n">{places.length}</span></div>
			{#if all}{#each places as p (p.line + p.what)}<div class="place"><span class="at">{p.line}</span><code>{p.what}</code></div>{/each}{/if}
		{/each}
		{#if !all}<Button size="sm" variant="ghost" onclick={() => (all = true)}>Show every place</Button>{/if}
	</DetailSection>
{/if}

<DetailSection title="Run it">
	<div class="code"><code>{command}</code><CopyButton text={command} label="Copy the command" /></div>
	{#if !ofTokens && !info.kit}
		<Prose tone="muted">Against any other repo, kit or not:</Prose>
		<div class="code"><code>{elsewhere}</code><CopyButton text={elsewhere} label="Copy the command" /></div>
	{:else if ofTokens}
		<Prose tone="muted">Runs over this repo’s tokens. Another repo checks its own color pairs with a “contrast” block in its parasol-check.json.</Prose>
	{:else}
		<Prose tone="muted">Only for an app that builds on @parasolui/ui; in any other repo it is off.</Prose>
	{/if}
</DetailSection>

<style>
	.sample {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		& figure {
			display: flex;
			flex-direction: column;
			gap: var(--parasol-space-1-5);
			margin: 0;
		}
		& figcaption {
			display: flex;
			align-items: center;
			gap: var(--parasol-space-1-5);
			font-size: var(--parasol-type-label);
			& span {
				margin-inline-start: auto;
				font-family: var(--parasol-font-mono);
				color: var(--subtle-foreground);
			}
		}
		& [data-side='bad'] figcaption {
			color: var(--color-parasol-status-error);
		}
		& [data-side='good'] figcaption {
			color: var(--color-parasol-status-ok);
		}
		& pre {
			margin: 0;
			padding: var(--parasol-space-2-5) var(--parasol-space-3);
			border-radius: var(--parasol-radius-6);
			background: var(--parasol-tint-hover);
			font-family: var(--parasol-font-mono);
			font-size: var(--parasol-type-label);
			overflow-x: auto;
			overscroll-behavior-x: none;
			tab-size: 2;
			user-select: text;
		}
	}
	.pairs {
		display: grid;
		gap: var(--parasol-space-2);
	}
	.swatch {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: baseline;
		gap: var(--parasol-space-1) var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.aa {
		font-size: var(--parasol-type-heading);
	}
	.ratio {
		font-size: var(--parasol-type-body);
		font-variant-numeric: tabular-nums;
	}
	.names {
		grid-column: 1 / -1;
		font-size: var(--parasol-type-caption);
		overflow-wrap: anywhere;
	}
	.stage {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.pair {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		& :global(.link) {
			flex: 1;
			width: auto;
			min-width: 0;
		}
	}
	.file {
		display: flex;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		padding-block: var(--parasol-space-1);
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		color: var(--foreground);
		overflow-wrap: anywhere;
		user-select: text;
	}
	.n {
		flex: none;
		color: var(--subtle-foreground);
	}
	.place {
		display: flex;
		gap: var(--parasol-space-2);
		padding-block: var(--parasol-space-0-5);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		& code {
			min-width: 0;
			overflow-wrap: anywhere;
			user-select: text;
		}
	}
	.at {
		flex: none;
		width: var(--parasol-space-10);
		text-align: end;
		font-variant-numeric: tabular-nums;
		color: var(--subtle-foreground);
	}
	.code {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		margin-block: var(--parasol-space-1);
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
</style>
