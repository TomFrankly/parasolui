/**
 * Where the Chat demo's replies come from. The app only knows `ChatEngine`: it sends the
 * conversation and draws whatever chunks come back. This file's engine is scripted: it picks an
 * answer written ahead of time (scripts.ts) and plays it back with a model's rhythm. Nothing leaves
 * the browser.
 *
 * A real provider goes behind the same interface: call its streaming API in `send`, turn its events
 * into `text` and `tool` chunks, and hand `signal` to the request so Stop cancels it.
 *
 *   for await (const chunk of engine.send(messages, { signal })) …
 */
import type { ChatToolStatus } from '@parasolui/ui/chat'
import { FALLBACK, SCRIPTS, type Script } from './scripts'

/** One message of the conversation, as the engine reads it. */
export type EngineMessage = { role: 'user' | 'assistant'; text: string }

/** What a reply streams: words of the answer, or a tool step starting or ending (same `id`). */
export type Chunk =
	| { type: 'text'; text: string }
	| { type: 'tool'; id: string; name: string; summary: string; status: ChatToolStatus; icon?: string; detail?: string }

export interface ChatEngine {
	/** Streams the reply to the last user message. Ends early, quietly, once `signal` aborts. */
	send(messages: EngineMessage[], options?: { signal?: AbortSignal }): AsyncIterable<Chunk>
}

/** A pause that ends early when the reply is stopped. */
function wait(ms: number, signal?: AbortSignal) {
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
const plain = (text: string) =>
	text
		.toLowerCase()
		.replace(/[’']/g, "'")
		.replace(/[^\p{L}\p{N}'\s]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()

/** The script for a message: a suggested prompt's own, else the one whose keywords match most, else the fallback. */
export function scriptFor(text: string): Script {
	const said = plain(text)
	const exact = SCRIPTS.find((s) => s.starter && plain(s.starter.text) === said)
	if (exact) return exact
	let best: Script | undefined
	let score = 0
	for (const s of SCRIPTS) {
		const hits = s.match.filter((re) => re.test(said)).length
		if (hits > score) {
			best = s
			score = hits
		}
	}
	return best ?? FALLBACK
}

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
 * The scripted engine. `fast()` is read on each reply: true streams in whole lines with short
 * pauses (the demo sets it for reduced motion and for the Fast setting).
 */
export function scriptedEngine({ fast }: { fast: () => boolean }): ChatEngine {
	// Regenerating the same question plays its next written version, where it has more than one.
	const asked = new Map<string, number>()
	return {
		async *send(messages, { signal } = {}) {
			const question = [...messages].reverse().find((m) => m.role === 'user')?.text ?? ''
			const script = scriptFor(question)
			const n = asked.get(script.id) ?? 0
			asked.set(script.id, n + 1)
			const answer = script.answers[n % script.answers.length]
			const quick = fast()

			// Thinking.
			await wait(quick ? 250 : jitter(650, 200), signal)
			for (const [i, tool] of (script.tools ?? []).entries()) {
				if (signal?.aborted) return
				const step = { type: 'tool' as const, id: `${script.id}-${i}`, name: tool.name, summary: tool.summary, icon: tool.icon }
				yield { ...step, status: 'running' }
				await wait(quick ? 300 : jitter(1000, 250), signal)
				if (signal?.aborted) return
				yield { ...step, status: 'done', detail: tool.detail }
				await wait(quick ? 100 : jitter(300, 100), signal)
			}
			for (const piece of pieces(answer, quick)) {
				if (signal?.aborted) return
				yield { type: 'text', text: piece }
				await wait(quick ? 30 : jitter(55, 25), signal)
			}
		},
	}
}
