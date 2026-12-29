<!--
  One conversation, the view's page for a row: its bar (Back or Close, Close conversation or Reopen,
  Assign to me, Snooze, Details, ‹ ›; on a phone Back, Close conversation and ⋯ with the rest), the
  thread with the reply box floating at its foot, and the side pane beside it, with a tab per panel at its top: Customer (the customer, the row's
  properties, edited in place as on any page of the views, and their purchase history) and
  Assistant (an AI chat about the ticket). The pane is the kit's SidePane: it eases open and shut, a
  narrow page shuts it, and opened there it floats over the thread's edge. While it shows,
  it hands its commands to the app's registry (`opened.page`), and its bar runs them from there.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { formatKey, hostPlatform, type ActionRegistry } from '@parasolui/ui/actions'
	import type { OpenedRow, ViewModel } from '@parasolui/views'
	import { PageProperties } from '@parasolui/views'
	import { orderAt, type Edit } from '@parasolui/views/core'
	import { BarButton, DetailSection, PageHeader, PrevNext, SidePane, StatusBadge, shellTooltip } from '@parasolui/ui/desktop'
	import { PaneTabs, TabPanel, type PaneTab } from '@parasolui/ui/tab-strip'
	import { ChatComposer, ChatMessage, ChatPane } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { formatOf } from '@parasolui/ui/text'
	import { barEdges } from '@parasolui/ui/toolbar'
	import { webHref } from '@parasolui/ui/value'
	import type { ToasterStore } from '@parasolui/ui/toast'
	import { ME, post, source, stamp, threads, FIELDS } from './desk.svelte'
	import { opened, snoozeTimes, type ConversationCommands } from './commands.svelte'
	import { PURCHASE_STATUS, formatDay, formatMoney, purchasesOf } from './purchases'
	import { assistant } from './assist.svelte'
	import { avatarOf } from '../shared/people'
	import { linked } from './links'
	import Assistant from './Assistant.svelte'

	let { p, model, toaster, actions }: { p: OpenedRow; model: () => ViewModel | undefined; toaster: ToasterStore; actions: ActionRegistry } = $props()

	const id = $derived(p.id)
	const value = (field: string) => source.cell(id, field).value
	const subject = $derived(String(value('subject') ?? ''))
	const customer = $derived(String(value('customer') ?? ''))
	const status = $derived(value('status'))
	const snoozed = $derived(!!value('snoozed'))
	const thread = $derived(threads[id] ?? [])
	const email = $derived(String(value('email') ?? ''))
	const purchases = $derived(purchasesOf(email, String(value('plan') ?? '')))

	/** The side pane's tabs, as a help desk's apps panel: an icon each, its name in the tooltip. */
	const SIDE_TABS: PaneTab<'customer' | 'assistant'>[] = [
		{ id: 'customer', label: 'Customer', icon: 'lucide:user' },
		{ id: 'assistant', label: 'Assistant', icon: 'lucide:sparkles' },
	]

	// The details pane sits beside the thread while the page has room for both (SidePane shuts it
	// otherwise, and floats it over the thread when it's opened then).
	let details = $state(true)
	let side = $state<HTMLElement>()
	/** The pane lies over the thread now (a narrow page). */
	const floating = () => !!side?.closest('[data-floating]')
	// Each conversation keeps its own draft, and Reply or Note.
	const drafts = $state<Record<string, string>>({})
	const modes = $state<Record<string, 'agent' | 'note'>>({})
	const mode = $derived(modes[id] ?? 'agent')
	let sent = $state(0)

	// Snoozed until only while it's snoozed: Snooze in the bar sets it.
	const shownFields = $derived(FIELDS.filter((f) => ['status', 'priority', 'assignee', 'tags', 'created'].includes(f.id) || (f.id === 'snoozed' && snoozed)))
	const customerFields = FIELDS.filter((f) => ['email', 'plan'].includes(f.id))

	function send(text: string) {
		post(id, mode, text)
		sent++
	}

	/**
	 * Changes the conversation as an action in the bar does. When that takes it out of the view (closed
	 * in the Inbox, snoozed), the next one opens in its place, as Gmail moves on after an archive;
	 * on a phone the list shows again. The toast's Undo puts it back and opens it again.
	 */
	async function change(edits: Edit[], label: string, said: string) {
		const vm = model()
		const before = edits.map((e) => ({ row: e.row, field: e.field, value: source.cell(e.row, e.field).value }))
		const at = vm ? vm.position(id) : -1
		const next = vm && at >= 0 ? (orderAt(vm.order, at + 1) ?? orderAt(vm.order, at - 1)) : undefined
		const was = id
		const as = p.as === 'page' ? 'page' : 'side'
		source.write(edits, label)
		await tick()
		if (vm && vm.position(was) < 0) {
			if (p.stacked || !next) p.close()
			else vm.open(next, as)
			toaster.show({
				status: 'success',
				title: said,
				action: {
					label: 'Undo',
					undo: true,
					onClick: () => {
						source.write(before, `Undo ${label}`)
						model()?.open(was, as)
					},
				},
			})
		}
	}

	const closeIt = () => change([{ row: id, field: 'status', value: 'closed' }], 'Close conversation', `Closed “${subject}”`)
	const reopen = () => change([{ row: id, field: 'status', value: 'open' }, { row: id, field: 'snoozed', value: null }], 'Reopen', `Reopened “${subject}”`)
	const assign = () => change([{ row: id, field: 'assignee', value: ME }], 'Assign to me', `Assigned “${subject}” to you`)

	const snooze = (when: Date, hint: string) => change([{ row: id, field: 'snoozed', value: stamp(when.getTime()) }], 'Snooze', `Snoozed until ${hint}`)
	const unsnooze = () => change([{ row: id, field: 'snoozed', value: null }], 'Unsnooze', `Unsnoozed “${subject}”`)

	let replyBox = $state<ReturnType<typeof ChatComposer>>()
	/** Reply or Add note: the box in that mode, the caret in it (the details shut when they lie over it). */
	async function write(kind: 'agent' | 'note') {
		modes[id] = kind
		if (floating()) details = false
		await tick()
		replyBox?.focus()
	}

	// What the app's commands do to this conversation, while it shows.
	const commands: ConversationCommands = {
		get id() {
			return id
		},
		closed: () => status === 'closed',
		snoozed: () => snoozed,
		details: () => details,
		close: closeIt,
		reopen,
		assign,
		snooze,
		unsnooze,
		toggleDetails: () => (details = !details),
		write,
	}
	$effect(() => {
		opened.page = commands
		return () => {
			if (opened.page === commands) opened.page = null
		}
	})
	const mac = hostPlatform() === 'mac'
	/** A command's shortcut for a tooltip. */
	const keyOf = (action: string) => {
		const k = actions.get(action)?.keys?.[0]
		return k ? formatKey(k, mac) : undefined
	}
	const run = (action: string) => () => actions.run(action)

	/** The assistant's answer in the reply box, as plain text: a draft's quoted lines, else the whole answer. */
	async function useAsReply(answer: string) {
		const quoted = answer.split('\n').filter((l) => l.startsWith('>'))
		const text = quoted.length ? quoted.map((l) => l.replace(/^>\s?/, '')).join('\n') : answer
		drafts[id] = text.replace(/\*\*(.+?)\*\*|\*(.+?)\*/g, '$1$2').trim()
		await write('agent')
	}
</script>

{#snippet detailsToggle()}
	<BarButton icon="lucide:panel-right" label={details ? 'Hide details' : 'Show details'} labels="hide" aria-pressed={details} data-parasol-pane-toggle onclick={run('conversation.details')} />
{/snippet}

{#snippet snoozeRows()}
	{#each snoozeTimes() as s (s.id)}
		<DropdownMenu.Item onSelect={() => snooze(s.when, s.hint)}>{s.label}<DropdownMenu.Shortcut>{s.hint}</DropdownMenu.Shortcut></DropdownMenu.Item>
	{/each}
	{#if snoozed}
		<DropdownMenu.Separator />
		<DropdownMenu.Item onSelect={run('conversation.unsnooze')}>Unsnooze</DropdownMenu.Item>
	{/if}
{/snippet}

<div class="hd-page" data-testid="conversation">
	<section class="hd-main" aria-label={subject}>
		<PageHeader title={subject} compact>
			{#snippet leading()}
				<Button variant="ghost" size="icon-sm" data-stack-back={p.stacked ? '' : undefined} aria-label={p.stacked ? 'Back' : 'Hide conversation'} onclick={p.close} {@attach shellTooltip(p.stacked ? 'Back' : 'Hide conversation')}>
					<ParasolIcon name={p.stacked ? 'lucide:chevron-left' : 'lucide:panel-right-close'} class={p.stacked ? 'size-5' : undefined} />
				</Button>
			{/snippet}
			{#snippet actions()}
				{#if status === 'closed'}
					<BarButton icon="lucide:rotate-ccw" label="Reopen" labels={p.stacked ? 'hide' : undefined} onclick={run('conversation.close')} keys={keyOf('conversation.close')} />
				{:else}
					<BarButton icon="lucide:circle-check" label="Close conversation" short="Close" labels={p.stacked ? 'hide' : undefined} onclick={run('conversation.close')} keys={keyOf('conversation.close')} />
				{/if}
				{#if p.stacked}
					<!-- A phone's bar has room for one action beside the subject: the rest are in ⋯, and Back is the way to the next conversation. -->
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}<BarButton {...props} icon="lucide:ellipsis" label="Conversation menu" labels="hide" data-testid="conversation-menu" />{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="min-w-48">
							{#if value('assignee') !== ME}<DropdownMenu.Item onSelect={run('conversation.assign')}><ParasolIcon name="lucide:circle-user" />Assign to me</DropdownMenu.Item>{/if}
							<DropdownMenu.Sub>
								<DropdownMenu.SubTrigger><ParasolIcon name="lucide:calendar-clock" />Snooze</DropdownMenu.SubTrigger>
								<DropdownMenu.SubContent class="min-w-48">{@render snoozeRows()}</DropdownMenu.SubContent>
							</DropdownMenu.Sub>
							<DropdownMenu.Item onSelect={run('conversation.details')}><ParasolIcon name="lucide:panel-right" />{details ? 'Hide details' : 'Show details'}</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				{:else}
					{#if value('assignee') !== ME}<BarButton icon="lucide:circle-user" label="Assign to me" short="Assign" onclick={run('conversation.assign')} keys={keyOf('conversation.assign')} />{/if}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}<BarButton {...props} icon="lucide:calendar-clock" label="Snooze" keys={keyOf('conversation.snooze')} />{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="min-w-48">
							{@render snoozeRows()}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
					<PrevNext position={p.index < 0 ? undefined : formatOf(p.index + 1, p.count)} onprev={p.prev && run('conversation.previous')} onnext={p.next && run('conversation.next')} keys={[keyOf('conversation.previous') ?? '', keyOf('conversation.next') ?? '']} />
					<!-- Show details sits at the bar's end while the pane is closed; open, the pane's own bar has it (Hide details), where its close button would be. -->
					{#if !details}{@render detailsToggle()}{/if}
				{/if}
			{/snippet}
		</PageHeader>
		<div class="hd-thread">
			<ChatPane follow="end" asked={sent} edges="list" overhang="0px" label="Messages" measure="44rem">
				{#each thread as m (m.id)}
					<div class={['hd-message', m.kind === 'note' && 'hd-note']} data-kind={m.kind}>
						<ChatMessage density="roomy" padding="tight" class="rounded-lg" author={m.author} avatar={avatarOf(m.author)} at={m.at} datetime={m.at} mine={m.kind !== 'customer'}>
							<p class="hd-text">{#each linked(m.text) as part, i (i)}{#if part.href}<a href={webHref(part.href)} target="_blank" rel="noopener noreferrer">{part.text}</a>{:else}{part.text}{/if}{/each}</p>
							{#if m.kind === 'note'}<p class="hd-private"><ParasolIcon name="lucide:lock" class="size-3" />Internal note · {customer} can’t see it</p>{/if}
						</ChatMessage>
					</div>
				{/each}
				{#snippet composer()}
					<div class={['hd-composer', mode === 'note' && 'hd-note']}>
						<ChatComposer
							bind:this={replyBox}
							bind:value={() => drafts[id] ?? '', (v) => (drafts[id] = v)}
							onsubmit={send}
							label={mode === 'note' ? 'Internal note' : 'Reply'}
							placeholder={mode === 'note' ? 'Add a note. Only your team sees it.' : `Reply to ${customer}…`}
							sendLabel={mode === 'note' ? 'Add note' : 'Send'}
							maxLines={8}
							expandable
							resizable>
							{#snippet tools()}
								<SegmentedControl
									bind:value={() => mode, (v) => (modes[id] = v)}
									label="Reply or note"
									fit={false}
									options={[
										{ value: 'agent', label: 'Reply', icon: 'lucide:send' },
										{ value: 'note', label: 'Note', icon: 'lucide:sticky-note' },
									]} />
							{/snippet}
						</ChatComposer>
					</div>
				{/snippet}
			</ChatPane>
		</div>
	</section>
	<SidePane bind:open={details} defaultSize={360} min={288} max={480} room={360} label="Side panel width">
		{#snippet children()}
			{@const vm = model()}
			<aside bind:this={side} class="hd-details" aria-label="Side panel">
				<div class="hd-side-bar" {@attach barEdges()}>
					<PaneTabs id="hd-side" items={SIDE_TABS} bind:value={assistant.tab} label="Side panel" icons="only" testid="hd-side-tabs" />
					{@render detailsToggle()}
				</div>
				{#if assistant.tab === 'customer'}
					<TabPanel tabs="hd-side" value="customer" class="hd-customer parasol-scroll-inset">
						<div class="hd-who">
							<!-- img-ok: a small bundled avatar beside its own name, with no loading or failed state to show. -->
							<img class="hd-picture" src={avatarOf(customer)} alt="" />
							<div class="min-w-0">
								<h2 class="hd-name truncate">{customer}</h2>
								<p class="hd-email truncate">{email}</p>
							</div>
						</div>
						{#if vm}
							<DetailSection title="Conversation">
								<PageProperties {vm} {id} fields={shownFields} />
							</DetailSection>
							<DetailSection title="Customer">
								<PageProperties {vm} {id} fields={customerFields} testid="customer-properties" />
							</DetailSection>
						{/if}
						<DetailSection title="Purchase history">
							{#if purchases.length}
								<ul class="hd-orders" data-testid="purchase-history">
									{#each purchases as o (o.id)}
										<li>
											<span class="hd-order-item">{o.item}</span>
											<span class="hd-order-amount">{formatMoney(o.amount)}</span>
											<span class="hd-order-date">{formatDay(o.date)}</span>
											<StatusBadge tone={PURCHASE_STATUS[o.status].tone} label={PURCHASE_STATUS[o.status].label} />
										</li>
									{/each}
								</ul>
							{:else}
								<p class="hd-email">No purchases yet.</p>
							{/if}
						</DetailSection>
					</TabPanel>
				{:else}
					<TabPanel tabs="hd-side" value="assistant" focusable={false} class="hd-assistant">
						<Assistant {id} {customer} onreply={useAsReply} />
					</TabPanel>
				{/if}
			</aside>
		{/snippet}
	</SidePane>
</div>

<style>
	.hd-page {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		height: 100%;
	}
	.hd-main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.hd-thread {
		position: relative;
		flex: 1;
		min-height: 0;
	}
	.hd-details {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	/* The pane's bar: its tabs, then Hide details; the same height and edge as the thread's header. */
	.hd-side-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		flex: none;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding: 0 calc(var(--parasol-bar-gutter-end, var(--parasol-bar-gutter)) - var(--parasol-bar-hang-end, 0px)) 0 calc(var(--parasol-bar-gutter) - var(--parasol-bar-hang-start, 0px));
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.hd-details :global(.hd-customer) {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: var(--parasol-overscroll, none);
		scrollbar-gutter: stable;
		/* The header's edges; the scrollbar's room comes out of the end side. */
		padding: var(--parasol-inset) max(0px, calc(var(--parasol-gutter-end) - var(--parasol-scrollbar-gutter))) var(--parasol-section-gap) var(--parasol-gutter);
	}
	.hd-details :global(.hd-assistant) {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
	}
	.hd-who {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.hd-picture {
		flex: none;
		width: var(--parasol-space-12);
		height: var(--parasol-space-12);
		border-radius: var(--parasol-radius-8);
		object-fit: cover;
	}
	.hd-name {
		margin: 0;
		font-size: var(--parasol-type-heading);
		font-weight: var(--parasol-font-weight-semibold);
		line-height: var(--parasol-leading-heading);
		color: var(--foreground-strong);
	}
	.hd-email {
		margin: var(--parasol-space-1) 0 0;
		color: var(--muted-foreground);
	}
	/* A purchase: its item and amount on one line, its date and status under them. */
	.hd-orders {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		li {
			display: grid;
			grid-template-columns: 1fr auto;
			align-items: center;
			gap: var(--parasol-space-0-5) var(--parasol-space-2);
			> :global(:last-child) {
				justify-self: end;
			}
		}
	}
	.hd-order-item {
		min-width: 0;
		font-weight: var(--parasol-font-weight-medium);
		color: var(--foreground-strong);
	}
	.hd-order-amount {
		font-variant-numeric: tabular-nums;
	}
	.hd-order-date {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.hd-text {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		a {
			text-decoration: underline;
			text-decoration-color: color-mix(in oklch, currentColor 40%, transparent);
			text-underline-offset: 0.18em;
		}
		@media (hover: hover) {
			a:hover {
				text-decoration-color: currentColor;
			}
		}
	}
	/* An internal note: a quiet amber tint, as help desks set notes apart from what the customer sees. */
	.hd-note :global(.chat-msg) {
		background: var(--parasol-hue-amber-tint);
	}
	.hd-composer.hd-note :global(.chat-field) {
		--chat-field-bg: linear-gradient(var(--parasol-hue-amber-tint) 0 0), var(--background);
	}
	.hd-private {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		margin: var(--parasol-space-1) 0 0;
		color: var(--parasol-hue-amber-text);
		font-size: var(--parasol-type-label);
	}
</style>
