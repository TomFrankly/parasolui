/**
 * The Help desk's Assistant tab: an AI chat about the open conversation, one per conversation,
 * kept in memory while the demo runs. The model switcher lists Claude's models; every reply is
 * scripted here from the conversation's own data (its thread, the customer's purchases, other
 * conversations), so it's about the ticket on screen, and what the Context menu lets it read
 * decides what it can say: with a source off, it asks for it instead.
 */
import type { ChatStarter } from '@parasolui/ui/chat'
import { estimateTokens } from '@parasolui/ui/chat'
import type { ModelId, PlayTool, Source } from '../shared/assistant'
import type { ToolStep } from '../chat/store.svelte'
import { ME, nameOf, source, threads, STATUSES, type Entry } from './desk.svelte'
import { PURCHASE_STATUS, formatDay, formatMoney, purchasesOf } from './purchases'

export type ContextId = 'ticket' | 'customer' | 'past' | 'docs'

/** The Context menu's rows: what the assistant may read. `tokens` here is the fixed part; the ticket's own is its thread. */
export const CONTEXT: (Source & { id: ContextId })[] = [
	{ id: 'ticket', label: 'This ticket', icon: 'lucide:message-square', tokens: 400 },
	{ id: 'customer', label: 'Customer history', icon: 'lucide:receipt', tokens: 900 },
	{ id: 'past', label: 'Past tickets', icon: 'lucide:history', tokens: 6_500 },
	{ id: 'docs', label: 'Help docs', icon: 'lucide:book-open', tokens: 18_000 },
]

export const STARTERS: ChatStarter[] = [
	{ text: 'Summarize this ticket', icon: 'lucide:list' },
	{ text: 'Draft a reply', icon: 'lucide:pen-line' },
	{ text: 'What has this customer bought?', icon: 'lucide:receipt' },
	{ text: 'Find similar past tickets', icon: 'lucide:history' },
]

export type AssistTurn = { id: string; question: string; answer: string; tools: ToolStep[]; state: 'waiting' | 'writing' | 'done' | 'stopped' }

class Assistant {
	/** The side pane's open tab, kept from one conversation to the next. */
	tab = $state<'customer' | 'assistant'>('customer')
	model = $state<ModelId>('sonnet')
	on = $state<Record<string, boolean>>({ ticket: true, customer: true, past: false, docs: true })
	/** Each conversation's chat with the assistant. */
	chats = $state<Record<string, AssistTurn[]>>({})
}
export const assistant = new Assistant()

/** About how full the context is: the system prompt, what the Context menu lets in, and the chat so far. */
export function tokensFor(id: string): number {
	let n = 1_800
	for (const c of CONTEXT) if (assistant.on[c.id]) n += c.tokens
	if (assistant.on.ticket) n += (threads[id] ?? []).reduce((sum, m) => sum + estimateTokens(m.text), 0)
	for (const t of assistant.chats[id] ?? []) n += estimateTokens(t.question) + estimateTokens(t.answer) + t.tools.length * 500
	return n
}

const text = (id: string, field: string) => String(source.cell(id, field).value ?? '')
const first = (name: string) => name.split(' ')[0]
/** A message's first sentence, for quoting it short. */
const opening = (m: Entry) => (m.text.match(/^.*?[.!?](\s|$)/)?.[0] ?? m.text).trim()
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** What a reply says about one tag of the conversation. */
const TAG_LINES: Record<string, string> = {
	Account: 'I’ve checked your account, and everything on our side looks right. Signing out everywhere (Settings › Security › Sign out of all devices) and signing in again usually clears this up.',
	Billing: 'I’ve looked at your billing history, and I can see what happened. I’ll put it right today and send you a receipt once it’s done.',
	Bug: 'Thanks for the details: I was able to reproduce it, and I’ve passed it to our engineers with your steps.',
	'How-to': 'Good news: you can do that today. Here’s how.',
	'Feature request': 'It’s not something we offer yet, but I’ve added your vote to the request, and we read every one when we plan.',
	Mobile: 'Could you tell me which phone and app version you’re on (Settings › About)? That helps us track it down.',
	Sync: 'Disconnecting the integration and connecting it again (Settings › Integrations) usually gets the sync going again.',
	Integrations: 'Disconnecting the integration and connecting it again (Settings › Integrations) usually fixes this.',
	API: 'I’ve checked the API logs for your workspace, and I can see the requests coming in.',
	Import: 'If you can send me the file (or a few rows of it), I’ll look at what’s being dropped.',
	Performance: 'I’ve asked our team to look at your workspace’s load times, and I’ll write back as soon as I hear.',
}

function ask(id: ContextId) {
	const c = CONTEXT.find((x) => x.id === id)!
	return `I can’t see ${id === 'ticket' ? 'this ticket' : lower(c.label)} right now. Turn on **${c.label}** in the Context menu under the input, then ask again.`
}

/** A scripted reply to `question` about conversation `id`, with what the Context menu lets it read. */
export function replyFor(id: string, question: string): { id: string; tools: PlayTool[]; answer: string } {
	const on = assistant.on
	const q = question.toLowerCase()
	const customer = text(id, 'customer')
	const email = text(id, 'email')
	const plan = text(id, 'plan')
	const subject = text(id, 'subject')
	const tags = (source.cell(id, 'tags').value as string[] | null) ?? []
	const thread = threads[id] ?? []
	const tools: PlayTool[] = []
	const key = `${id}-${Date.now()}`

	// What they bought.
	if (/bought|buy|purchase|order|paid|pay|charge|refund|invoice|spent/.test(q)) {
		if (!on.customer) return { id: key, tools, answer: ask('customer') }
		const list = purchasesOf(email, plan)
		tools.push({ name: 'Look up purchases', summary: email, icon: 'lucide:receipt', detail: `${list.length} ${list.length === 1 ? 'purchase' : 'purchases'} found` })
		if (!list.length) return { id: key, tools, answer: `**${customer}** is on the ${plan} plan and hasn’t bought anything yet.` }
		const total = list.filter((p) => p.status === 'paid').reduce((n, p) => n + p.amount, 0)
		const rows = list.map((p) => `- **${p.item}**, ${formatMoney(p.amount)}: ${PURCHASE_STATUS[p.status].label.toLowerCase()} ${formatDay(p.date)}`).join('\n')
		const odd = list.find((p) => p.status !== 'paid')
		const note = odd ? `\n\nOne to look at: the ${formatDay(odd.date)} charge for *${odd.item}* is **${PURCHASE_STATUS[odd.status].label.toLowerCase()}**.` : '\n\nEvery charge went through.'
		return { id: key, tools, answer: `**${customer}** is on the **${plan}** plan and has paid ${formatMoney(total)} in all:\n\n${rows}${note}` }
	}

	// Other conversations: this customer's, then ones with the same tags.
	if (/similar|past|before|earlier|other ticket|history|related|same/.test(q)) {
		if (!on.past) return { id: key, tools, answer: ask('past') }
		const all = source.rows
		const theirs = all.filter((r) => r !== id && text(r, 'customer') === customer)
		const alike = all.filter((r) => r !== id && !theirs.includes(r) && ((source.cell(r, 'tags').value as string[] | null) ?? []).some((t) => tags.includes(t))).slice(0, 3)
		tools.push({ name: 'Search past tickets', summary: tags.length ? `${customer}, ${tags.join(', ')}` : customer, icon: 'lucide:history', detail: `${theirs.length + alike.length} found` })
		const line = (r: string) => `- **${text(r, 'subject')}** (${STATUSES.find((s) => s.id === source.cell(r, 'status').value)?.label ?? ''})`
		const parts: string[] = []
		parts.push(theirs.length ? `${first(customer)} has written in before:\n\n${theirs.map(line).join('\n')}` : `This is ${first(customer)}’s first conversation with us.`)
		if (alike.length) parts.push(`Other conversations tagged ${tags.join(', ')}:\n\n${alike.map(line).join('\n')}`)
		return { id: key, tools, answer: parts.join('\n\n') }
	}

	if (!on.ticket) return { id: key, tools, answer: ask('ticket') }
	const fromThem = thread.filter((m) => m.kind === 'customer')
	const ours = thread.filter((m) => m.kind === 'agent')
	const notes = thread.filter((m) => m.kind === 'note')
	const last = thread.filter((m) => m.kind !== 'note').at(-1)
	const status = source.cell(id, 'status').value

	// A draft reply.
	if (/draft|reply|write|respond|answer|email/.test(q)) {
		const tag = tags[0]
		if (on.docs && tag) tools.push({ name: 'Search help docs', summary: `“${tag}”`, icon: 'lucide:book-open', detail: `Found 2 articles: “${tag} basics” and “Troubleshooting ${lower(tag)}”` })
		const middle = (tag && TAG_LINES[tag]) || 'I’ve looked into it, and I’ll keep you posted as soon as I know more.'
		const docs = on.docs && tag ? `\n\nThere’s a step-by-step guide in our help center, too: *${tag} basics*.` : ''
		const me = first(nameOf(ME) ?? 'Thomas')
		return { id: key, tools, answer: `Here’s a draft for ${first(customer)}:\n\n> Hi ${first(customer)},\n>\n> Thanks for getting in touch. ${middle}${docs.replace(/\n\n/g, '\n>\n> ')}\n>\n> Let me know if that helps.\n>\n> ${me}\n\nUse **Use as reply** below to put it in the reply box.` }
	}

	// A summary (and anything else).
	if (/summar|tl;?dr|what.*(about|happen|going on)|recap|catch me up/.test(q) || !/\?/.test(q)) {
		const said = fromThem[0] ? `“${opening(fromThem[0])}”` : 'nothing yet'
		const sofar = ours.length ? `${ours.length} ${ours.length === 1 ? 'reply' : 'replies'} from the team, the last from ${ours.at(-1)!.author}.` : 'No one has replied yet.'
		const note = notes.length ? `\n- **Internal note:** “${opening(notes.at(-1)!)}”` : ''
		const latest = last && last !== fromThem[0] ? `\n- **Latest:** ${last.author}: “${opening(last)}”` : ''
		const next = status === 'closed' ? 'It’s closed: nothing to do unless they write back.' : status === 'waiting' ? `You’re waiting on ${first(customer)}. Snooze it until they answer.` : last?.kind === 'customer' ? `${first(customer)} is waiting on you: reply next.` : 'Follow up if you don’t hear back.'
		return { id: key, tools, answer: `**${customer}** (${plan} plan) wrote in: *${subject}*.\n\n- **They said:** ${said}\n- **So far:** ${sofar}${note}${latest}\n\n**Next step:** ${next}` }
	}

	return {
		id: key,
		tools,
		answer: `I’m a scripted assistant in this demo, so I answer a few things about this conversation. Try *Summarize this ticket*, *Draft a reply*, *What has this customer bought?* or *Find similar past tickets*.`,
	}
}
