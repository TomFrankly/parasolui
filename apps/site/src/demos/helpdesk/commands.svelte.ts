/**
 * The Help desk demo's commands, for its action registry beside the list's own (`host.actions()`):
 * go to each view, open a conversation by its subject or customer, and what the open conversation's
 * bar does (Reply, Add note, Close or Reopen, Assign to me, Snooze, Details, Previous and Next).
 * Each is enabled only when it applies. The bar's buttons and the Snooze menu run these same
 * commands, so a key, the palette and a click all do one thing.
 *
 * The open conversation's own commands live in its page (Conversation.svelte), which hands them
 * over here while it shows (`opened.page`).
 */
import type { Action, Item } from '@parasolui/ui/actions'
import { ME, source, VIEWS } from './desk.svelte'

/** What the conversation on screen can do, from its page. */
export type ConversationCommands = {
	id: string
	closed: () => boolean
	snoozed: () => boolean
	details: () => boolean
	close: () => void
	reopen: () => void
	assign: () => void
	snooze: (when: Date, hint: string) => void
	unsnooze: () => void
	toggleDetails: () => void
	write: (kind: 'agent' | 'note') => void
}

/** The conversation open now, while its page shows. Raw, so the page finds its own commands here again by identity. */
class Opened {
	page = $state.raw<ConversationCommands | null>(null)
}
export const opened = new Opened()

/** Snooze times: a few hours from now, tomorrow morning, next Monday morning. */
export function snoozeTimes() {
	const now = new Date()
	const later = new Date(now.getTime() + 3 * 3_600_000)
	later.setMinutes(0, 0, 0)
	const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8)
	const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (((8 - now.getDay()) % 7) || 7), 8)
	const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
	const day = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short' })
	return [
		{ id: 'later', label: 'Later today', when: later, hint: time(later) },
		{ id: 'tomorrow', label: 'Tomorrow', when: tomorrow, hint: `${day(tomorrow)} ${time(tomorrow)}` },
		{ id: 'week', label: 'Next week', when: monday, hint: `${day(monday)} ${time(monday)}` },
	]
}

/** What the commands reach in the app: going to a view, opening a conversation, stepping, the palette. */
export type HelpDeskApp = {
	current: () => string
	go: (view: string) => void
	open: (id: string) => void
	canStep: (by: 1 | -1) => boolean
	step: (by: 1 | -1) => void
	openPalette: (at: string) => void
}

export const SNOOZE = 'conversation.snooze'

export function helpDeskCommands(app: HelpDeskApp): Action[] {
	const page = () => opened.page
	const value = (id: string, field: string) => source.cell(id, field).value
	/** Every conversation, by subject, found by its customer too. */
	const conversations = (): Item[] =>
		source.rows.map((id) => {
			const customer = String(value(id, 'customer') ?? '')
			return {
				id: `conversation:${id}`,
				label: String(value(id, 'subject') ?? ''),
				hint: customer,
				aliases: [customer, String(value(id, 'email') ?? '')],
				icon: 'lucide:message-square',
				preview: { title: String(value(id, 'subject') ?? ''), text: String(value(id, 'preview') ?? ''), facts: [['Customer', customer]] },
				run: () => app.open(id),
			}
		})
	return [
		...VIEWS.map(
			(v): Action => ({
				id: `go.${v.id}`,
				label: `Go to ${v.name}`,
				group: 'Go to',
				icon: v.icon,
				enabled: () => app.current() !== v.id,
				run: () => app.go(v.id),
			}),
		),
		{ id: 'conversation.find', label: 'Open conversation…', group: 'Conversation', icon: 'lucide:search', aliases: ['find', 'search', 'customer'], page: conversations, run: () => app.openPalette('conversation.find') },
		{ id: 'conversation.reply', label: 'Reply', group: 'Conversation', icon: 'lucide:send', keys: ['R'], enabled: () => !!page(), run: () => page()?.write('agent') },
		{ id: 'conversation.note', label: 'Add note', group: 'Conversation', icon: 'lucide:sticky-note', keys: ['N'], aliases: ['comment', 'internal'], enabled: () => !!page(), run: () => page()?.write('note') },
		{
			id: 'conversation.close',
			label: 'Close or reopen conversation',
			labelNow: () => (page()?.closed() ? 'Reopen conversation' : 'Close conversation'),
			group: 'Conversation',
			icon: 'lucide:circle-check',
			keys: ['E'],
			aliases: ['done', 'archive', 'resolve'],
			enabled: () => !!page(),
			run: () => (page()?.closed() ? page()?.reopen() : page()?.close()),
		},
		{ id: 'conversation.assign', label: 'Assign to me', group: 'Conversation', icon: 'lucide:circle-user', keys: ['I'], enabled: () => !!page() && value(page()!.id, 'assignee') !== ME, run: () => page()?.assign() },
		{
			id: SNOOZE,
			label: 'Snooze…',
			group: 'Conversation',
			icon: 'lucide:calendar-clock',
			keys: ['B'],
			aliases: ['remind', 'later'],
			enabled: () => !!page() && !page()!.closed(),
			page: () => snoozeTimes().map((s) => ({ id: s.id, label: s.label, hint: s.hint, icon: 'lucide:clock', run: () => page()?.snooze(s.when, s.hint) })),
			run: () => app.openPalette(SNOOZE),
		},
		{ id: 'conversation.unsnooze', label: 'Unsnooze', group: 'Conversation', icon: 'lucide:sunrise', enabled: () => !!page()?.snoozed(), run: () => page()?.unsnooze() },
		{
			id: 'conversation.details',
			label: 'Show or hide details',
			labelNow: () => (page()?.details() ? 'Hide details' : 'Show details'),
			group: 'Conversation',
			icon: 'lucide:panel-right',
			enabled: () => !!page(),
			run: () => page()?.toggleDetails(),
		},
		{ id: 'conversation.next', label: 'Next conversation', group: 'Conversation', icon: 'lucide:chevron-down', keys: ['J'], enabled: () => app.canStep(1), run: () => app.step(1) },
		{ id: 'conversation.previous', label: 'Previous conversation', group: 'Conversation', icon: 'lucide:chevron-up', keys: ['K'], enabled: () => app.canStep(-1), run: () => app.step(-1) },
	]
}
