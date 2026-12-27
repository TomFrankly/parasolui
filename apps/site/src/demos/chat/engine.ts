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
import { play, type Chunk } from '../shared/assistant'
import { FALLBACK, SCRIPTS, type Script } from './scripts'
import type { ToolKind } from './tools'

/** One message of the conversation, as the engine reads it. */
export type EngineMessage = { role: 'user' | 'assistant'; text: string }

/** What a reply streams: words of the answer, or a tool step starting or ending (same `id`). */
export type { Chunk }

export interface ChatEngine {
	/** Streams the reply to the last user message, with only the tool steps `tools` allows. Ends early, quietly, once `signal` aborts. */
	send(messages: EngineMessage[], options?: { signal?: AbortSignal; tools?: (kind: ToolKind) => boolean }): AsyncIterable<Chunk>
}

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

/**
 * The scripted engine. `fast()` is read on each reply: true streams in whole lines with short
 * pauses (the demo sets it for reduced motion and for the Fast setting).
 */
export function scriptedEngine({ fast }: { fast: () => boolean }): ChatEngine {
	// Regenerating the same question plays its next written version, where it has more than one.
	const asked = new Map<string, number>()
	return {
		async *send(messages, { signal, tools } = {}) {
			const question = [...messages].reverse().find((m) => m.role === 'user')?.text ?? ''
			const script = scriptFor(question)
			const n = asked.get(script.id) ?? 0
			asked.set(script.id, n + 1)
			const steps = (script.tools ?? []).filter((t) => !tools || tools(t.kind))
			yield* play({ id: script.id, tools: steps, answer: script.answers[n % script.answers.length] }, { fast: fast(), signal })
		},
	}
}
