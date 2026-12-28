/**
 * The Help desk demo's data: the conversations as rows of a MemorySource (what the list shows and
 * the details pane edits), each conversation's messages beside it, and the saved views the sidebar
 * lists. All in memory: a reload starts over.
 */
import { MemorySource, type MemoryRow } from '@parasolui/views'
import { makeView, runQuery, type Field, type FilterItem, type ViewConfig } from '@parasolui/views/core'
import { avatarOf } from '../shared/people'
import { AGENTS, CUSTOMERS, ME, RAW } from './conversations'

export { AGENTS, ME }

export type Message = { id: string; kind: 'customer' | 'agent' | 'note'; author: string; at: string }
export type Entry = Message & { text: string }

const MIN = 60_000

/** A moment as the views store a date with a time: local, to the minute (`2026-12-10T09:42`). */
export function stamp(ms: number): string {
	const d = new Date(ms)
	const p = (n: number) => String(n).padStart(2, '0')
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export const STATUSES = [
	{ id: 'open', label: 'Open', hue: 'blue' },
	{ id: 'waiting', label: 'Waiting on customer', hue: 'amber' },
	{ id: 'closed', label: 'Closed', hue: 'green' },
] as const

const TAGS = ['Account', 'Billing', 'Bug', 'How-to', 'Feature request', 'Mobile', 'Sync', 'Integrations', 'API', 'Import', 'Performance'] as const
const TAG_HUES = ['teal', 'violet', 'rose', 'sky', 'indigo', 'cyan', 'lime', 'purple', 'pink', 'brown', 'orange'] as const

export const FIELDS: Field[] = [
	{ id: 'subject', name: 'Subject', type: 'text', primary: true },
	{ id: 'customer', name: 'Customer', type: 'text', readOnly: true },
	{ id: 'picture', name: 'Image', type: 'image', readOnly: true },
	{ id: 'email', name: 'Email', type: 'text', readOnly: true },
	{ id: 'plan', name: 'Plan', type: 'text', readOnly: true },
	// The newest message's opening words, for a search and a view that shows them.
	{ id: 'preview', name: 'Preview', type: 'text', readOnly: true },
	{ id: 'status', name: 'Status', type: 'choice', options: STATUSES.map((s) => ({ ...s })) },
	{
		id: 'priority',
		name: 'Priority',
		type: 'choice',
		options: [
			{ id: 'urgent', label: 'Urgent', hue: 'red' },
			{ id: 'high', label: 'High', hue: 'orange' },
			{ id: 'normal', label: 'Normal', hue: 'slate' },
			{ id: 'low', label: 'Low', hue: 'gray' },
		],
	},
	{ id: 'assignee', name: 'Assignee', type: 'choice', options: AGENTS.map((a) => ({ id: a.id, label: a.name, hue: 'gray' })) },
	{ id: 'tags', name: 'Tags', type: 'multi', options: TAGS.map((t, i) => ({ id: t, label: t, hue: TAG_HUES[i] })) },
	{ id: 'updated', name: 'Updated', type: 'date', dateFormat: 'relative', readOnly: true },
	{ id: 'created', name: 'Created', type: 'date', readOnly: true },
	{ id: 'snoozed', name: 'Snoozed until', type: 'date' },
]

const loaded = Date.now()
/** Each conversation's messages, oldest first. Kept beside the source: the rows hold what the list shows. */
export const threads = $state<Record<string, Entry[]>>({})

const rows: MemoryRow[] = RAW.map(([subject, c, status, priority, assignee, tags, snooze, messages], i) => {
	const id = `c${i + 1}`
	const [customer, email, plan] = CUSTOMERS[c]
	threads[id] = messages.map(([who, ago, text], n) => {
		const note = who.startsWith('!')
		const agent = AGENTS.find((a) => a.id === who.replace('!', ''))
		return { id: `${id}-${n}`, kind: note ? 'note' : agent ? 'agent' : 'customer', author: agent?.name ?? customer, at: stamp(loaded - ago * MIN), text }
	})
	const said = threads[id].filter((m) => m.kind !== 'note')
	const last = said[said.length - 1] ?? threads[id][threads[id].length - 1]
	return {
		id,
		values: {
			subject,
			customer,
			picture: avatarOf(customer) ?? null,
			email,
			plan,
			preview: last.text,
			status,
			priority,
			assignee: assignee || null,
			tags: tags ? tags.split(', ') : [],
			updated: threads[id][threads[id].length - 1].at,
			created: threads[id][0].at,
			// Snoozed until the next whole hour that many hours ahead.
			snoozed: snooze ? stamp(Math.ceil((loaded + snooze * 60 * MIN) / (60 * MIN)) * 60 * MIN) : null,
		},
	}
})

export const source = new MemorySource(FIELDS, rows)
// Conversations come in from customers, never from a New button; deleting one still works, with Undo.
source.can = { ...source.can, addRow: false, editFields: false, moveRows: false }

/** Who's assigned (the agent's name), for the details pane and the thread. */
export const nameOf = (agent: unknown) => AGENTS.find((a) => a.id === agent)?.name

const notSnoozed: FilterItem = { id: 'awake', field: 'snoozed', op: 'empty' }
type Starter = { id: string; name: string; icon: string; scope: FilterItem[]; shown: string[]; aside?: 'snoozed' }
const STARTERS: Starter[] = [
	{ id: 'inbox', name: 'Inbox', icon: 'lucide:mail', scope: [{ id: 'open', field: 'status', op: 'is', value: ['open'] }, notSnoozed], shown: ['priority'] },
	{ id: 'mine', name: 'Assigned to me', icon: 'lucide:circle-user', scope: [{ id: 'me', field: 'assignee', op: 'is', value: [ME] }, { id: 'active', field: 'status', op: 'is-not', value: ['closed'] }, notSnoozed], shown: ['priority'] },
	{ id: 'waiting', name: 'Waiting', icon: 'lucide:clock', scope: [{ id: 'waiting', field: 'status', op: 'is', value: ['waiting'] }, notSnoozed], shown: ['priority'] },
	{ id: 'snoozed', name: 'Snoozed', icon: 'lucide:calendar-clock', scope: [{ id: 'snoozed', field: 'snoozed', op: 'filled' }], shown: [], aside: 'snoozed' },
	{ id: 'closed', name: 'Closed', icon: 'lucide:circle-check', scope: [{ id: 'closed', field: 'status', op: 'is', value: ['closed'] }], shown: ['tags'] },
	{ id: 'all', name: 'All conversations', icon: 'lucide:layers', scope: [], shown: ['status'] },
]

export const VIEWS: ViewConfig[] = $state(
	STARTERS.map((s) =>
		makeView(FIELDS, {
			id: s.id,
			name: s.name,
			icon: s.icon,
			kind: 'list',
			scope: s.scope.length ? s.scope : undefined,
			sorts: [{ field: 'updated', dir: 'desc' }],
			// A mail list's rows: the customer's picture at the start, then who it's from with a tag and how long ago (when it's back, for a snoozed one), then the subject.
			list: { picture: 'start', initials: 'customer', headline: 'customer', aside: s.aside ?? 'updated', asideDate: s.aside ? 'short' : 'age', lines: 2 },
			gallery: { ...makeView(FIELDS, {}).gallery, cover: 'picture', fit: 'cover' },
			fields: FIELDS.map((f) => ({ id: f.id, hidden: f.id !== 'subject' && !s.shown.includes(f.id) ? true : undefined })),
		}),
	),
)

/** How many conversations a view lists. */
export const countOf = (view: ViewConfig) => runQuery(source, view).rows.length
/** The conversation a view lists first. */
export const firstOf = (view: ViewConfig): string | undefined => runQuery(source, view).rows[0]

/** Adds a reply or a note to a conversation; a reply becomes the row's preview and moves it to the top. */
export function post(id: string, kind: 'agent' | 'note', text: string) {
	const at = stamp(Date.now())
	const list = threads[id] ?? (threads[id] = [])
	list.push({ id: `${id}-${list.length}-${Date.now()}`, kind, author: nameOf(ME) ?? 'You', at, text })
	const edits = [{ row: id, field: 'updated', value: at }]
	if (kind === 'agent') edits.push({ row: id, field: 'preview', value: text })
	source.write(edits, kind === 'agent' ? 'Send reply' : 'Add note')
}
