/**
 * The sample notes and the Chat demo's sample answers are read on phones and on desktops: they say
 * nothing about where a part sits, a pointer, or a key outside what's said to need a keyboard.
 */
import { SCRIPTS } from '../chat/scripts'
import { SEED } from '../chat/seed'
import seed from './seed.json'

type Node = { type: string; text?: string; content?: Node[] }
const text = (n: Node): string => n.text ?? (n.content ?? []).map(text).join('')
const DESKTOP_ONLY = /on the (left|right)|at its left|\bclick|\bhover|right-click|\bby (its|the) (handle|grip)|your computer/i

test('the sample notes are true on a phone and on a desktop', () => {
	for (const note of seed.notes) {
		let underKeyboard = false
		for (const block of (note.doc as Node).content ?? []) {
			const said = text(block)
			if (block.type === 'heading') underKeyboard = said === 'With a keyboard'
			expect(said, note.title).not.toMatch(DESKTOP_ONLY)
			if (!underKeyboard) expect(said, note.title).not.toMatch(/[⌘⌥⇧]/)
		}
	}
})

test('the sample chat answers are true on a phone and on a desktop', () => {
	const answers = [...SCRIPTS.flatMap((s) => s.answers), ...SEED.flatMap((c) => c.turns.map((t) => t.answer))]
	for (const answer of answers) {
		expect(answer).not.toMatch(DESKTOP_ONLY)
		expect(answer).not.toMatch(/(press|with|in) ⌘/i)
	}
})
