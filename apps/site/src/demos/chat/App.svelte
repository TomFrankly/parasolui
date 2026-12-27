<!--
  Chat: an AI chat built from the kit's chat parts, with replies simulated in the browser. The
  sidebar lists the chats by date (on a phone, the home screen of the shell's stack, with a tab bar
  of Home, Search and New, and a chat is pushed over it); the main area is the open chat's ChatPane,
  or a new chat's suggested prompts. Replies come from a ChatEngine (engine.ts): here a scripted one
  that streams answers written ahead of time (scripts.ts), with no network and no model. Its
  commands are in one ActionRegistry, run from the command palette (⌘K), the menus and their keys
  while focus is in the demo. Under the input: the model switcher (Claude's models, every one
  playing the same scripted replies), the Tools menu (a reply shows only the steps of tools that
  are on) and the context ring. Clicking the chat's name in the header renames it in place, as
  Notion does; ⋯ › Rename does the same. The sidebar's foot has Search, Settings (General: the reply
  speed and Reset to sample chats; Appearance) and Theme, as every demo's.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import { ChatActions, ChatAnswer, ChatBubble, ChatComposer, ChatMarkdown, ChatPane, ChatStarters, ChatStatus, ChatToolCall, ChatTurn, estimateTokens } from '@parasolui/ui/chat'
	import { CommandPalette, DesktopShell, EmptyState, PageHeader, SettingRow, Sidebar, SidebarItem, SidebarSection, TabBar, shellTooltip, type ShellTip, type SidebarButton, type SidebarMode, type TabBarItem } from '@parasolui/ui/desktop'
	import { ActionRegistry, bindingKeys, type Item } from '@parasolui/ui/actions'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import type { IconName } from '@parasolui/ui/icon'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import * as Select from '@parasolui/ui/select'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import { motionReduced } from '@parasolui/ui/motion'
	import { demoKeys } from '../shared/demo-keys'
	import { lookRoot } from '../shared/appearance.svelte'
	import { DemoChrome } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import { PERSONAL } from '../shared/workspace'
	import { paletteHue } from '../shared/palette-hues'
	import AssistantTools from '../shared/AssistantTools.svelte'
	import { scriptedEngine, type EngineMessage } from './engine'
	import { TOOLS } from './tools'
	import { STARTERS } from './scripts'
	import { dateGroups, newId, store, watchChats, type Chat, type Turn } from './store.svelte'

	const toaster = createToaster()
	/** Where replies come from. A real provider would be another ChatEngine here. */
	const engine = scriptedEngine({ fast: () => store.speed === 'fast' || motionReduced() })

	// The demo's own width, not the window's: it sits in a small frame on a wide page.
	let width = $state(0)
	/** A phone: the shell is a stack, home the chats, a chat pushed over it. */
	let phone = $state(false)
	let pushed = $state(false)
	let tab = $state('home')
	let sidebarMode = $state<SidebarMode>('open')
	let sidebarWidth = $state(232)
	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	let root = $state<HTMLElement>()
	let pane = $state<ReturnType<typeof ChatPane> | null>(null)
	let field = $state<ReturnType<typeof ChatComposer> | null>(null)

	const chat = $derived(store.current)
	const groups = $derived(dateGroups(store.sorted))
	const sections = new FoldedSections('chat')

	// Replies being written, by chat. A chat keeps writing while another is on screen.
	let runs = $state.raw<Record<string, AbortController>>({})
	const running = $derived(!!chat && !!runs[chat.id])
	/** Changes each time a question is sent: ChatPane eases the new turn to the top. */
	let asked = $state(0)

	async function reply(c: Chat, turn: Turn) {
		const control = new AbortController()
		runs = { ...runs, [c.id]: control }
		turn.answer = ''
		turn.tools = []
		turn.state = 'waiting'
		const messages: EngineMessage[] = []
		for (const t of c.turns) {
			messages.push({ role: 'user', text: t.question })
			if (t.id === turn.id) break
			messages.push({ role: 'assistant', text: t.answer })
		}
		try {
			for await (const chunk of engine.send(messages, { signal: control.signal, tools: (kind) => !!store.tools[kind] })) {
				if (chunk.type === 'text') {
					turn.state = 'writing'
					turn.answer += chunk.text
				} else {
					const { type: _, ...step } = chunk
					const at = turn.tools.findIndex((s) => s.id === step.id)
					if (at < 0) turn.tools.push(step)
					else turn.tools[at] = step
				}
			}
		} finally {
			turn.state = control.signal.aborted ? 'stopped' : 'done'
			c.updated = Date.now()
			const { [c.id]: _, ...rest } = runs
			runs = rest
		}
	}

	function send(text: string) {
		const fresh = !chat
		const c = chat ?? store.start(text)
		if (runs[c.id]) return
		// A new chat draws a new pane: keep the typing in its composer.
		if (fresh && !phone) void tick().then(() => field?.focus())
		const now = Date.now()
		c.turns.push({ id: newId('turn'), question: text, answer: '', tools: [], state: 'waiting', at: now })
		c.updated = now
		asked++
		void reply(c, c.turns[c.turns.length - 1])
	}

	function stop() {
		if (chat) runs[chat.id]?.abort()
	}

	function regenerate() {
		const last = chat?.turns.at(-1)
		if (chat && last && !running) void reply(chat, last)
	}

	/** Takes the chat back to before this question, and puts the question back in the composer. */
	function rewind(turn: Turn) {
		if (!chat) return
		runs[chat.id]?.abort()
		const at = chat.turns.findIndex((t) => t.id === turn.id)
		if (at < 0) return
		chat.turns.splice(at)
		void field?.setText(turn.question)
	}

	async function newChat() {
		store.open = null
		if (phone) pushed = true
		await tick()
		if (!phone) field?.focus()
	}

	/** Opens a chat with its composer focused (not on a phone, where that would raise the keyboard). */
	async function openChat(id: string) {
		store.open = id
		if (phone) pushed = true
		await tick()
		if (!phone) field?.focus()
	}

	/** About how full the context is: the system prompt, the definitions of the tools that are on, and the chat so far. */
	const used = $derived(
		2_000 +
			TOOLS.reduce((n, t) => n + (store.tools[t.id] ? t.tokens : 0), 0) +
			(chat?.turns ?? []).reduce((n, t) => n + estimateTokens(t.question) + estimateTokens(t.answer) + t.tools.length * 600, 0),
	)

	/** The header's name is being typed in (a click on it, or Rename in ⋯ or the palette). */
	let titleEditing = $state(false)
	function renameTitle() {
		if (phone) pushed = true
		titleEditing = true
	}
	/** The sidebar row being renamed (its own menu's Rename). */
	let renaming = $state<string | null>(null)
	/** The chat the sidebar's menu was opened for. */
	let menuFor = $state<unknown>()
	function rename(id: string) {
		if (phone) pushed = false
		else sidebarMode = 'open'
		renaming = id
	}
	function renamed(id: string, title: string | null) {
		if (title) store.rename(id, title)
		renaming = null
	}

	function remove(id: string) {
		const c = store.find(id)
		if (!c) return
		runs[id]?.abort()
		const title = c.title
		const undo = store.remove(id)
		toaster.success(`Deleted “${title}”`, { action: { label: 'Undo', undo: true, onClick: undo } })
	}

	function resetChats() {
		for (const control of Object.values(runs)) control.abort()
		const undo = store.reset()
		toaster.success('Reset to sample chats', { action: { label: 'Undo', undo: true, onClick: undo } })
	}

	async function copyLast() {
		const answer = chat?.turns.at(-1)?.answer
		if (!answer) return
		try {
			await navigator.clipboard.writeText(answer)
			toaster.success('Copied')
		} catch {
			toaster.error('Couldn’t copy')
		}
	}

	function openPalette(at: string | null = null) {
		paletteAt = at
		palette = true
	}

	/** The date group a chat is listed under. */
	const groupOf = (c: Chat) => groups.find((g) => g.chats.includes(c))?.label
	const chats = (): Item[] =>
		store.sorted.map((c) => ({
			id: `chat:${c.id}`,
			label: c.title,
			hint: groupOf(c),
			icon: 'lucide:message-square',
			aliases: c.turns.slice(0, 2).map((t) => t.question),
			run: () => void openChat(c.id),
		}))

	/** Settings (General, then Appearance) and the Theme menu, as every demo's sidebar foot opens them. */
	const chrome = new DemoChrome([{ id: 'general', label: 'General', icon: 'lucide:settings', keywords: ['Reply speed', 'Fast', 'Natural', 'Reset to sample chats', 'Start over'] }])
	const actions = new ActionRegistry()
	actions.register(
		{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], inFields: true, hidden: true, run: () => openPalette() },
		{ id: 'chat.new', label: 'New chat', group: 'Conversation', icon: 'lucide:square-pen', keys: ['Mod+Shift+O'], inFields: true, run: () => void newChat() },
		{ id: 'chat.search', label: 'Search chats…', group: 'Go to', icon: 'lucide:search', aliases: ['find', 'open', 'history'], page: chats, run: () => openPalette('chat.search') },
		{ id: 'chat.stop', label: 'Stop', group: 'Conversation', icon: 'lucide:square', aliases: ['cancel'], enabled: () => running, run: stop },
		{ id: 'chat.regenerate', label: 'Regenerate', group: 'Conversation', icon: 'lucide:rotate-ccw', aliases: ['try again', 'ask again'], enabled: () => !!chat?.turns.length && !running, run: regenerate },
		{ id: 'chat.copy', label: 'Copy last response', group: 'Conversation', icon: 'lucide:copy', keys: ['Mod+Shift+C'], inFields: true, enabled: () => !!chat?.turns.at(-1)?.answer, run: () => void copyLast() },
		{ id: 'chat.rename', label: 'Rename chat', group: 'Conversation', icon: 'lucide:pencil', enabled: () => !!chat, run: renameTitle },
		{ id: 'chat.delete', label: 'Delete chat', group: 'Conversation', icon: 'lucide:trash-2', keys: ['Mod+Shift+Backspace'], inFields: true, noRecent: true, enabled: () => !!chat, run: () => chat && remove(chat.id) },
		{
			id: 'view.sidebar',
			label: 'Collapse or Expand Sidebar',
			labelNow: () => (sidebarMode === 'open' ? 'Collapse Sidebar' : 'Expand Sidebar'),
			group: 'View',
			icon: 'lucide:panel-left',
			keys: ['Mod+\\'],
			inFields: true,
			enabled: () => !phone,
			run: () => (sidebarMode = sidebarMode === 'open' ? 'rail' : 'open'),
		},
		{
			id: 'chat.speed',
			label: 'Fast replies on or off',
			labelNow: () => (store.speed === 'fast' ? 'Natural reply speed' : 'Fast replies'),
			group: 'View',
			icon: 'lucide:gauge',
			aliases: ['speed', 'stream'],
			run: () => (store.speed = store.speed === 'fast' ? 'natural' : 'fast'),
		},
		...chrome.actions(() => openPalette('theme.set')),
		{ id: 'data.reset', label: 'Reset to sample chats', group: 'App', icon: 'lucide:history', aliases: ['start over', 'clear'], noRecent: true, run: resetChats },
	)
	// Its keys only while focus is in the demo (or the last click was): it sits on a page.
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))

	const mac = isMacOs()
	/** An action's tooltip: its name now, and its shortcut as key caps. */
	function shortcut(id: string) {
		const key = actions.get(id)?.keys?.[0]
		return key ? bindingKeys(key, mac) : undefined
	}
	function tip(id: string, text = actions.labelOf(id)): ShellTip {
		return { text, keys: shortcut(id) }
	}

	// Saved a moment after each change (the chats, the open one, the speed, the model, the tools).
	let saving: ReturnType<typeof setTimeout> | undefined
	const saveSoon = () => {
		clearTimeout(saving)
		saving = setTimeout(() => store.save(), 400)
	}
	$effect(() => {
		void store.open
		void store.speed
		void store.model
		void $state.snapshot(store.tools)
		saveSoon()
	})
	$effect(() => watchChats(store.chats, saveSoon))
	$effect(() => () => clearTimeout(saving))
	// Leaving the demo stops what it was writing, and keeps it.
	onDestroy(() => {
		for (const control of Object.values(runs)) control.abort()
		queueMicrotask(() => store.save())
	})

	/** The sidebar header's buttons; a phone has them in its tab bar. */
	const sideButtons: SidebarButton[] = [
		{ icon: 'lucide:search', label: 'Search chats', keys: actions.get('chat.search')?.keys?.[0], onclick: () => openPalette('chat.search'), testid: 'chat-search' },
		{ icon: 'lucide:square-pen', label: 'New chat', keys: actions.get('chat.new')?.keys?.[0], onclick: () => void newChat(), testid: 'chat-new' },
	]
	const SPEEDS = { natural: 'Natural', fast: 'Fast' } as const
	/** A phone's tab bar: home (the chats), then two actions that leave it the current tab. */
	const TABS: TabBarItem[] = [
		{ id: 'home', label: 'Home', icon: 'lucide:house' },
		{ id: 'search', label: 'Search', icon: 'lucide:search', onclick: () => openPalette('chat.search'), testid: 'chat-search' },
		{ id: 'new', label: 'New', icon: 'lucide:square-pen', onclick: () => void newChat(), testid: 'chat-new' },
	]
</script>

<!-- One chat's row in the sidebar; its right-click menu and ⋯ are the list's ContextMenu. -->
{#snippet chatRow(c: Chat)}
	{#if renaming === c.id}
		<li>
			<InlineEdit editing value={c.title} label="Chat name" placeholder="New chat" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={(text) => renamed(c.id, text)} oncancel={() => renamed(c.id, null)} />
		</li>
	{:else}
		<ContextMenu.Trigger value={c.id}>
			{#snippet child({ props })}
				<SidebarItem {...props} label={c.title} active={store.open === c.id} onclick={() => void openChat(c.id)} data-chat-row={c.id}>
					{#snippet menu()}<ContextMenu.Grip label="Chat menu" icon="lucide:ellipsis" value={c.id} />{/snippet}
				</SidebarItem>
			{/snippet}
		</ContextMenu.Trigger>
	{/if}
{/snippet}

{#snippet newChatAction()}
	<Button variant="ghost" size="icon-xs" aria-label="New chat" onclick={() => void newChat()} data-testid="chat-section-new" {@attach shellTooltip(tip('chat.new'))}>
		<ParasolIcon name="lucide:plus" class="size-4" />
	</Button>
{/snippet}

<!-- The sidebar's rows: the chats by date. New chat and Search chats are in its header (a rail has no header, so they're rows there; on a phone, the tab bar's). -->
{#snippet nav()}
	{#if !phone && sidebarMode === 'rail'}
		<SidebarSection>
			<SidebarItem icon="lucide:square-pen" label="New chat" title={tip('chat.new')} onclick={() => void newChat()} data-testid="chat-new" />
			<SidebarItem icon="lucide:search" label="Search chats" title={tip('chat.search', 'Search chats')} onclick={() => openPalette('chat.search')} data-testid="chat-search" />
		</SidebarSection>
	{/if}
	<ContextMenu.Root bind:value={menuFor}>
		{#each groups as g (g.label)}
			<!-- A new chat is listed under Today, so that heading has the + for one. -->
			<SidebarSection label={g.label} hideInRail bind:open={() => sections.open(g.label), (v) => sections.set(g.label, v)} actions={g.label === 'Today' ? newChatAction : undefined}>
				{#each g.chats as c (c.id)}{@render chatRow(c)}{/each}
			</SidebarSection>
		{/each}
		<ContextMenu.Content class="min-w-40">
			<ContextMenu.Item disabled={!menuFor} onSelect={() => menuFor && rename(String(menuFor))}><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={!menuFor} onSelect={() => menuFor && remove(String(menuFor))}><ParasolIcon name="lucide:trash-2" />Delete<ContextMenu.Shortcut keys={shortcut('chat.delete')} /></ContextMenu.Item>
		</ContextMenu.Content>
	</ContextMenu.Root>
{/snippet}

<!-- The sidebar's foot: Search, Settings and Theme, as every demo's. -->
{#snippet sidebarFoot()}
	<SidebarFoot {chrome} {phone} onsearch={() => openPalette()} searchText="Search commands and chats" testid="chat" workspace={PERSONAL} />
{/snippet}

<!-- The open chat's name in the header: plain text a click types in, as Notion's page title. -->
{#snippet chatName()}
	{#if chat}
		{@const id = chat.id}
		<InlineEdit look="quiet" bind:editing={titleEditing} value={chat.title} label="Chat name" placeholder="New chat" oncommit={(text) => text && store.rename(id, text)} data-testid="chat-title-field" textProps={{ 'data-testid': 'chat-title' } as Record<string, string>} />
	{/if}
{/snippet}

{#snippet turnView(turn: Turn, last: boolean)}
	{@const live = turn.state === 'waiting' || turn.state === 'writing'}
	<ChatTurn id={turn.id}>
		<ChatBubble>
			{turn.question}
			{#snippet actions()}<ChatActions align="end" copy={turn.question} onrewind={() => rewind(turn)} />{/snippet}
		</ChatBubble>
		{#each turn.tools as step (step.id)}
			{#if step.detail}
				<ChatToolCall name={step.name} summary={step.summary} status={step.status} icon={step.icon as IconName | undefined}>
					<ChatMarkdown text={step.detail} />
				</ChatToolCall>
			{:else}
				<ChatToolCall name={step.name} summary={step.summary} status={step.status} icon={step.icon as IconName | undefined} />
			{/if}
		{/each}
		{#if turn.state === 'waiting' && !turn.tools.some((s) => s.status === 'running')}
			<ChatStatus label="Thinking" />
		{/if}
		{#if turn.answer}
			<ChatAnswer markdown={turn.answer} streaming={live} onreveal={() => pane?.update()} />
		{/if}
		{#if turn.state === 'stopped'}
			<p class="text-label text-muted-foreground m-0">Stopped</p>
		{/if}
		{#if !live}
			<ChatActions copy={turn.answer || undefined} onagain={last && !running ? regenerate : undefined} againLabel="Regenerate" />
		{/if}
	</ChatTurn>
{/snippet}

<div class="chat-demo relative flex min-h-0 min-w-0 flex-1 overflow-hidden" bind:clientWidth={width} bind:this={root} {@attach lookRoot} data-testid="chat-demo">
	<DesktopShell fill="parent" embedded stack={BREAKPOINTS.phone} bind:pushed bind:narrow={phone}>
		{#snippet sidebar()}
			{#if width}
				<Sidebar title={phone ? 'Chat' : undefined} toggleAt="start" buttons={phone ? undefined : sideButtons} label="Chats" bind:mode={sidebarMode} bind:width={sidebarWidth} flyout={false} minWidth={180} maxWidth={320} footer={sidebarFoot}>{@render nav()}</Sidebar>
			{/if}
		{/snippet}
		{#snippet tabBar()}
			<TabBar items={TABS} bind:value={tab} />
		{/snippet}
		{#snippet overlay()}
			<CommandPalette container={root} bind:open={palette} bind:at={paletteAt} {actions} hues={paletteHue} placeholder="Search commands and chats" screen={phone || undefined} />
			<Toaster {toaster} undoKey hotkeysWithin={root} />
			<DemoSettings {chrome} {phone}>
				{#snippet page(p)}
					{#if p.id === 'general'}
						<SettingRow label="Reply speed" description="How fast the scripted replies are written out. Fast writes them a line at a time.">
							<Select.Root type="single" value={store.speed} onValueChange={(v) => v && (store.speed = v as keyof typeof SPEEDS)}>
								<Select.Trigger size="sm" aria-label="Reply speed" data-testid="chat-setting-speed">{SPEEDS[store.speed]}</Select.Trigger>
								<Select.Content align="end">
									{#each Object.entries(SPEEDS) as [value, label] (value)}<Select.Item {value} {label} />{/each}
								</Select.Content>
							</Select.Root>
						</SettingRow>
						<SettingRow label="Reset to sample chats" description="Puts back the chats the demo ships with. You can undo it for a few seconds.">
							<Button size="sm" variant="secondary" onclick={() => ((chrome.settingsOpen = false), resetChats())} data-testid="chat-reset">Reset</Button>
						</SettingRow>
					{/if}
				{/snippet}
			</DemoSettings>
		{/snippet}
		{#if width}
			<div class="flex min-h-0 min-w-0 flex-1 flex-col">
				<PageHeader title={chat?.title ?? 'New chat'} level={2} sidebarToggle={phone} heading={chat ? chatName : undefined}>
					{#snippet actions()}
						{#if phone || sidebarMode !== 'open'}
							<Button variant="ghost" size="icon-sm" aria-label="New chat" onclick={() => void newChat()} {@attach shellTooltip(tip('chat.new'))}>
								<ParasolIcon name="lucide:square-pen" />
							</Button>
						{/if}
						{#if chat}
							{@const id = chat.id}
							<DropdownMenu.Root>
								<DropdownMenu.Trigger>
									{#snippet child({ props })}
										<Button {...props} variant="ghost" size="icon-sm" aria-label="Chat menu" {@attach shellTooltip('Chat menu')}>
											<ParasolIcon name="lucide:ellipsis" />
										</Button>
									{/snippet}
								</DropdownMenu.Trigger>
								<!-- workaround: the dropdown gives focus back to its button even when Rename moved it to the name field. -->
								<DropdownMenu.Content align="end" class="min-w-40" onCloseAutoFocus={(e) => titleEditing && e.preventDefault()}>
									<DropdownMenu.Item onSelect={renameTitle}><ParasolIcon name="lucide:pencil" />Rename</DropdownMenu.Item>
									<DropdownMenu.Separator />
									<DropdownMenu.Item onSelect={() => remove(id)}><ParasolIcon name="lucide:trash-2" />Delete<DropdownMenu.Shortcut keys={shortcut('chat.delete')} /></DropdownMenu.Item>
								</DropdownMenu.Content>
							</DropdownMenu.Root>
						{/if}
					{/snippet}
				</PageHeader>
				<div class="flex min-h-0 min-w-0 flex-1">
					{#key store.open}
						<ChatPane bind:this={pane} {asked} isEmpty={!chat?.turns.length} label={chat ? chat.title : 'New chat'}>
							{#snippet empty()}
								<EmptyState icon="lucide:sparkles" title="What can I help with?" description="Replies here are scripted and play back in your browser. Nothing you type is sent anywhere." align="start" />
								<ChatStarters items={STARTERS} onpick={send} />
							{/snippet}
							{#each chat?.turns ?? [] as turn, i (turn.id)}
								{@render turnView(turn, i === (chat?.turns.length ?? 0) - 1)}
							{/each}
							{#snippet composer()}
								<ChatComposer bind:this={field} placeholder="Ask anything" {running} onsubmit={send} onstop={stop}>
									{#snippet tools()}
										<AssistantTools bind:model={store.model} bind:on={store.tools} sources={TOOLS} menu="Tools" icon="lucide:wrench" heading="Tools this chat can use" tip="What the assistant can use" {used} />
									{/snippet}
								</ChatComposer>
							{/snippet}
						</ChatPane>
					{/key}
				</div>
			</div>
		{/if}
	</DesktopShell>
</div>
