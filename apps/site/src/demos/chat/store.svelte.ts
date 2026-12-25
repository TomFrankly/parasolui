/**
 * The Chat demo's data: the chats, the one open, the reply speed, the model and the tools on.
 * Kept in this browser's localStorage under `parasolui-site:chat-demo`, a moment after each change; nothing is sent
 * anywhere. Reset puts the sample chats back (seed.ts), dated from now.
 */
import type { ChatToolStatus } from '@parasolui/ui/chat'
import { SEED } from './seed'
import { isModel, type ModelId } from '../shared/assistant'
import { TOOLS, TOOLS_ON, type ToolKind } from './tools'

export type ToolStep = { id: string; name: string; summary: string; status: ChatToolStatus; icon?: string; detail?: string }
/** `waiting`: sent, nothing written yet. `writing`: the answer is streaming. */
export type TurnState = 'waiting' | 'writing' | 'done' | 'stopped'
export type Turn = { id: string; question: string; answer: string; tools: ToolStep[]; state: TurnState; at: number }
export type Chat = { id: string; title: string; created: number; updated: number; turns: Turn[] }
export type Speed = 'natural' | 'fast'

type Saved = { version: 1; chats: Chat[]; open: string | null; speed: Speed; model?: ModelId; tools?: Partial<Record<ToolKind, boolean>> }

const KEY = 'parasolui-site:chat-demo'
const MIN = 60_000

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

/** A new chat's name: its first question, cut at a word near 40 characters (as ChatGPT names a chat). */
export function titleFrom(question: string) {
	const line = question.replace(/\s+/g, ' ').trim()
	if (line.length <= 40) return line || 'New chat'
	const cut = line.slice(0, 40)
	return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 24)).replace(/[\s,.;:!?-]+$/, '')}…`
}

function seeded(now = Date.now()): Chat[] {
	return SEED.map((c, i) => {
		const at = now - c.ago * MIN
		const turns = c.turns.map(
			(t, n): Turn => ({
				id: `seed-${i}-${n}`,
				question: t.question,
				answer: t.answer,
				tools: (t.tools ?? []).map((tool, k) => ({ id: `seed-${i}-${n}-${k}`, ...tool, status: 'done' })),
				state: 'done',
				// A minute or two between turns, the last at the chat's time.
				at: at - (c.turns.length - 1 - n) * 2 * MIN,
			}),
		)
		return { id: `seed-${i}`, title: c.title, created: turns[0].at, updated: at, turns }
	})
}

function load(): Saved | null {
	try {
		const raw = localStorage.getItem(KEY)
		if (!raw) return null
		const saved = JSON.parse(raw) as Saved
		if (saved?.version !== 1 || !Array.isArray(saved.chats)) return null
		// A reply cut off by the reload ends there.
		for (const c of saved.chats) for (const t of c.turns) if (t.state === 'waiting' || t.state === 'writing') t.state = 'stopped'
		return saved
	} catch {
		return null
	}
}

class ChatStore {
	chats = $state<Chat[]>([])
	/** The chat on screen; null is a new chat not yet sent. */
	open = $state<string | null>(null)
	speed = $state<Speed>('natural')
	/** The model the switcher shows. Every model plays the same scripted replies. */
	model = $state<ModelId>('opus')
	/** The Tools menu's switches. */
	tools = $state<Record<string, boolean>>({ ...TOOLS_ON })

	constructor() {
		const saved = typeof localStorage === 'undefined' ? null : load()
		this.chats = saved?.chats ?? seeded()
		this.open = saved ? saved.open : null
		this.speed = saved?.speed ?? 'natural'
		const model = saved?.model
		if (isModel(model)) this.model = model
		for (const t of TOOLS) {
			const on = saved?.tools?.[t.id]
			if (typeof on === 'boolean') this.tools[t.id] = on
		}
	}

	get current(): Chat | undefined {
		return this.chats.find((c) => c.id === this.open)
	}
	/** Newest first. */
	get sorted(): Chat[] {
		return [...this.chats].sort((a, b) => b.updated - a.updated)
	}
	find(id: string) {
		return this.chats.find((c) => c.id === id)
	}

	/** A new chat holding its first question; it becomes the open one. Returns the stored (reactive) chat. */
	start(question: string): Chat {
		const now = Date.now()
		this.chats.push({ id: newId('chat'), title: titleFrom(question), created: now, updated: now, turns: [] })
		const chat = this.chats[this.chats.length - 1]
		this.open = chat.id
		return chat
	}
	rename(id: string, title: string) {
		const c = this.find(id)
		if (c && title.trim()) c.title = title.trim()
	}
	/** Deletes a chat; the returned function puts it back. */
	remove(id: string): () => void {
		const at = this.chats.findIndex((c) => c.id === id)
		if (at < 0) return () => {}
		const [gone] = this.chats.splice(at, 1)
		const wasOpen = this.open === id
		if (wasOpen) this.open = null
		const copy = $state.snapshot(gone) as Chat
		return () => {
			if (this.find(id)) return
			this.chats.splice(Math.min(at, this.chats.length), 0, copy)
			if (wasOpen) this.open = id
		}
	}
	/** Back to the sample chats; the returned function puts back what was here. */
	reset(): () => void {
		const before = $state.snapshot({ chats: this.chats, open: this.open }) as { chats: Chat[]; open: string | null }
		this.chats = seeded()
		this.open = null
		return () => {
			this.chats = before.chats
			this.open = before.open
		}
	}

	save() {
		try {
			const saved: Saved = { version: 1, chats: $state.snapshot(this.chats) as Chat[], open: this.open, speed: this.speed, model: this.model, tools: { ...this.tools } }
			localStorage.setItem(KEY, JSON.stringify(saved))
		} catch {
			// Storage full or turned off: the demo goes on in memory.
		}
	}
}

export const store = new ChatStore()

/**
 * Calls `changed` now and after any change to `chats`, from inside an effect. Each turn is watched on
 * its own: a reply changes its turn with every word, and only that turn is read again.
 */
export function watchChats(chats: Chat[], changed: () => void) {
	changed()
	for (const c of chats)
		$effect(() => {
			for (const k in c) if (k !== 'turns') void c[k as keyof Chat]
			changed()
			for (const t of c.turns)
				$effect(() => {
					void $state.snapshot(t)
					changed()
				})
		})
}

/** The sidebar's date groups, as ChatGPT's: Today, Yesterday, Previous 7 days, Previous 30 days, then Older. */
export function dateGroups(chats: Chat[], now = Date.now()): { label: string; chats: Chat[] }[] {
	const day = new Date(now)
	day.setHours(0, 0, 0, 0)
	const start = day.getTime()
	const DAY = 86_400_000
	const bounds: [string, number][] = [
		['Today', start],
		['Yesterday', start - DAY],
		['Previous 7 days', start - 7 * DAY],
		['Previous 30 days', start - 30 * DAY],
		['Older', -Infinity],
	]
	const out = bounds.map(([label]) => ({ label, chats: [] as Chat[] }))
	for (const c of chats) out[bounds.findIndex(([, from]) => c.updated >= from)].chats.push(c)
	return out.filter((g) => g.chats.length)
}
