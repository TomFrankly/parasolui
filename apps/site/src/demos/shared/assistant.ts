/**
 * What the demos' AI assistants share: the models their switcher lists, what a reply streams, and
 * the playback that writes a scripted answer out with a model's rhythm. Every reply is written
 * ahead of time and played back in the browser: the model picked changes its name in the bar, not
 * what it says. Nothing leaves the browser.
 */
import type { ChatToolStatus } from '@parasolui/ui/chat'

export type ModelId = 'opus' | 'sonnet' | 'haiku'
export type Model = { id: ModelId; name: string; short: string; window: number }

/** The switcher's models, the most capable first. `window` is the context window the ring measures against. */
export const MODELS: Model[] = [
	{ id: 'opus', name: 'Claude Opus 5.5', short: 'Opus 5.5', window: 200_000 },
	{ id: 'sonnet', name: 'Claude Sonnet 5.5', short: 'Sonnet 5.5', window: 200_000 },
	{ id: 'haiku', name: 'Claude Haiku 5.5', short: 'Haiku 5.5', window: 200_000 },
]
export const modelOf = (id: string) => MODELS.find((m) => m.id === id) ?? MODELS[0]
export const isModel = (id: unknown): id is ModelId => MODELS.some((m) => m.id === id)

/**
 * One thing the assistant may read or use, a row of the switches menu under the input: a source of
 * context (this ticket, help docs) or a tool (Web search). `tokens` is about what it adds to the
 * context while it's on, for the ring.
 */
export type Source = { id: string; label: string; icon: `${string}:${string}`; tokens: number }

/** What a reply streams: words of the answer, or a tool step starting or ending (same `id`). */
export type Chunk =
	| { type: 'text'; text: string }
	| { type: 'tool'; id: string; name: string; summary: string; status: ChatToolStatus; icon?: string; detail?: string }

/** A tool step a scripted reply shows before its answer. */
export type PlayTool = { name: string; summary: string; icon?: string; detail?: string }

/** A pause that ends early when the reply is stopped. */
export function wait(ms: number, signal?: AbortSignal) {
	return new Promise<void>((done) => {
		if (signal?.aborted) return done()
		const timer = setTimeout(finish, ms)
		function finish() {
			clearTimeout(timer)
			signal?.removeEventListener('abort', finish)
			done()
		}
		signal?.addEventListener('abort', finish, { once: true })
	})
}

const jitter = (ms: number, spread: number) => ms + (Math.random() * 2 - 1) * spread

/** The answer's text in the pieces it streams in: words (with their spaces) a few at a time, or whole lines when fast. */
function pieces(text: string, fast: boolean): string[] {
	if (fast) return text.match(/[^\n]*\n*/g)?.filter(Boolean) ?? [text]
	const words = text.match(/\s*\S+/g) ?? []
	const out: string[] = []
	for (let i = 0; i < words.length; ) {
		const n = 1 + Math.floor(Math.random() * 3)
		out.push(words.slice(i, i + n).join(''))
		i += n
	}
	// The text's own trailing line breaks.
	const tail = text.match(/\s*$/)?.[0]
	if (tail) out.push(tail)
	return out
}

/**
 * Plays a written reply back: a pause to think, each tool step running then done, then the answer
 * a few words at a time (whole lines when `fast`). Ends early, quietly, once `signal` aborts.
 */
export async function* play(reply: { id: string; tools?: PlayTool[]; answer: string }, { fast, signal }: { fast: boolean; signal?: AbortSignal }): AsyncGenerator<Chunk> {
	await wait(fast ? 250 : jitter(650, 200), signal)
	for (const [i, tool] of (reply.tools ?? []).entries()) {
		if (signal?.aborted) return
		const step = { type: 'tool' as const, id: `${reply.id}-${i}`, name: tool.name, summary: tool.summary, icon: tool.icon }
		yield { ...step, status: 'running' }
		await wait(fast ? 300 : jitter(1000, 250), signal)
		if (signal?.aborted) return
		yield { ...step, status: 'done', detail: tool.detail }
		await wait(fast ? 100 : jitter(300, 100), signal)
	}
	for (const piece of pieces(reply.answer, fast)) {
		if (signal?.aborted) return
		yield { type: 'text', text: piece }
		await wait(fast ? 30 : jitter(55, 25), signal)
	}
}
