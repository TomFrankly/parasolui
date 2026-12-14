<!--
  One conversation, the view's page for a row: its bar (Back or Close, Close conversation or Reopen,
  Assign to me, Snooze, Details, ‹ ›), the thread with the reply box floating at its foot, and the
  details pane beside it (the customer, then the row's properties, edited in place as on any page
  of the views). A narrow page shows the details in place of the thread instead. While it shows,
  it hands its commands to the app's registry (`opened.page`), and its bar runs them from there.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { formatKey, hostPlatform, type ActionRegistry } from '@parasolui/ui/actions'
	import type { OpenedRow, ViewModel } from '@parasolui/views'
	import { PageProperties } from '@parasolui/views'
	import { orderAt, type Edit } from '@parasolui/views/core'
	import { BarButton, DetailPanel, DetailSection, PageHeader, PrevNext, shellTooltip } from '@parasolui/ui/desktop'
	import { ChatComposer, ChatMessage, ChatPane } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { formatOf } from '@parasolui/ui/text'
	import type { ToasterStore } from '@parasolui/ui/toast'
	import { ME, post, source, stamp, threads, FIELDS } from './desk.svelte'
	import { opened, snoozeTimes, type ConversationCommands } from './commands.svelte'

	let { p, model, toaster, actions }: { p: OpenedRow; model: () => ViewModel | undefined; toaster: ToasterStore; actions: ActionRegistry } = $props()

	const id = $derived(p.id)
	const value = (field: string) => source.cell(id, field).value
	const subject = $derived(String(value('subject') ?? ''))
	const customer = $derived(String(value('customer') ?? ''))
	const status = $derived(value('status'))
	const snoozed = $derived(!!value('snoozed'))
	const thread = $derived(threads[id] ?? [])

	// The details pane sits beside the thread while the page has room for both; otherwise it takes
	// the thread's place while it's shown. Hiding or showing it is remembered while the demo runs.
	let width = $state(0)
	const roomy = $derived(width >= 700)
	let wanted = $state<boolean | null>(null)
	const details = $derived(wanted ?? roomy)
	const alone = $derived(details && !roomy && width > 0)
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
	/** Reply or Add note: the box in that mode, the caret in it (in place of the details on a narrow page). */
	async function write(kind: 'agent' | 'note') {
		modes[id] = kind
		if (alone) wanted = false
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
		toggleDetails: () => (wanted = !details),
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
</script>

{#snippet detailsToggle()}
	<BarButton icon="lucide:panel-right" label={details ? 'Hide details' : 'Show details'} labels="hide" aria-pressed={details} onclick={run('conversation.details')} />
{/snippet}

<div class="hd-page" bind:clientWidth={width} data-testid="conversation">
	{#if !alone}
		<section class="hd-main" aria-label={subject}>
			<PageHeader title={subject} compact>
				{#snippet leading()}
					<Button variant="ghost" size="icon-sm" aria-label={p.stacked ? 'Back' : 'Close'} onclick={p.close} {@attach shellTooltip(p.stacked ? 'Back' : 'Close')}>
						<ParasolIcon name={p.stacked ? 'lucide:chevron-left' : 'lucide:panel-right-close'} class={p.stacked ? 'size-5' : undefined} />
					</Button>
				{/snippet}
				{#snippet actions()}
					{#if status === 'closed'}
						<BarButton icon="lucide:rotate-ccw" label="Reopen" onclick={run('conversation.close')} keys={keyOf('conversation.close')} />
					{:else}
						<BarButton icon="lucide:circle-check" label="Close conversation" short="Close" onclick={run('conversation.close')} keys={keyOf('conversation.close')} />
					{/if}
					{#if value('assignee') !== ME}<BarButton icon="lucide:circle-user" label="Assign to me" short="Assign" onclick={run('conversation.assign')} keys={keyOf('conversation.assign')} />{/if}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}<BarButton {...props} icon="lucide:calendar-clock" label="Snooze" keys={keyOf('conversation.snooze')} />{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="min-w-48">
							{#each snoozeTimes() as s (s.id)}
								<DropdownMenu.Item onSelect={() => snooze(s.when, s.hint)}>{s.label}<DropdownMenu.Shortcut>{s.hint}</DropdownMenu.Shortcut></DropdownMenu.Item>
							{/each}
							{#if snoozed}
								<DropdownMenu.Separator />
								<DropdownMenu.Item onSelect={run('conversation.unsnooze')}>Unsnooze</DropdownMenu.Item>
							{/if}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
					<!-- A phone's bar has no room for ‹ ›: Back returns to the list. -->
					{#if !p.stacked}<PrevNext position={p.index < 0 ? undefined : formatOf(p.index + 1, p.count)} onprev={p.prev && run('conversation.previous')} onnext={p.next && run('conversation.next')} keys={[keyOf('conversation.previous') ?? '', keyOf('conversation.next') ?? '']} />{/if}
					<!-- Show details sits at the bar's end while the pane is closed; open, the pane's own bar has it (Hide details), where its close button would be. -->
					{#if !details}{@render detailsToggle()}{/if}
				{/snippet}
			</PageHeader>
			<div class="hd-thread">
				<ChatPane follow="end" asked={sent} scrollbarGutter="both" label="Messages" measure="44rem">
					{#each thread as m (m.id)}
						<div class={['hd-message', m.kind === 'note' && 'hd-note']} data-kind={m.kind}>
							<ChatMessage density="roomy" padding="tight" class="rounded-lg" author={m.author} at={m.at} datetime={m.at} mine={m.kind !== 'customer'}>
								<p class="hd-text">{m.text}</p>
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
	{/if}
	{#if details}
		{@const vm = model()}
		<!-- A help desk's details pane grows with the page (Front's, Gorgias's), so on a wide page its
		     properties sit label beside value; narrower than DetailFields' 24em they stack. -->
		<aside class={['hd-details', alone ? 'alone flex-1' : 'w-[clamp(17rem,38%,25rem)] flex-none']} aria-label="Details">
			<DetailPanel title={customer} subtitle={String(value('email') ?? '')} compact>
				{#snippet actions()}{@render detailsToggle()}{/snippet}
				{#if vm}
					<DetailSection title="Conversation">
						<PageProperties {vm} {id} fields={shownFields} />
					</DetailSection>
					<DetailSection title="Customer">
						<PageProperties {vm} {id} fields={customerFields} testid="customer-properties" />
					</DetailSection>
				{/if}
			</DetailPanel>
		</aside>
	{/if}
</div>

<style>
	.hd-page {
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
		min-height: 0;
		border-left: 1px solid var(--border);
	}
	.hd-details.alone {
		border-left: 0;
	}
	.hd-text {
		margin: 0;
		white-space: pre-wrap;
	}
	/* An internal note: a quiet amber tint, as help desks set notes apart from what the customer sees. */
	.hd-note :global(.chat-msg),
	.hd-composer.hd-note :global(.chat-field) {
		background: var(--parasol-hue-amber-tint);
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
