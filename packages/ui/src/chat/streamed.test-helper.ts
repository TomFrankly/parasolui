// Seeded answers for the streaming tests: real Markdown, and pieces of it in any order.

/** A seeded `next(n)`: a whole number from 0 up to n. */
export function random(seed: number): (n: number) => number {
	return (n) => {
		seed = (seed * 1664525 + 1013904223) >>> 0
		return Math.floor((seed / 2 ** 32) * n)
	}
}

const PIECES = ['word', 'a', ' ', ' ', '  ', '\n', '\n', '\n\n', '**', '*', '***', '__', '_', '`', '```', '```ts\n', '\n```\n', '~~~\n', '[', ']', '](', ')', '[x](https://a.b)', '- ', '\n- ', '\n  - ', '1. ', '\n2) ', '# ', '\n## ', '> ', '\n> ', '\n---\n', '| a | b |', '\n| a | b |\n| --- | :-: |\n', '\n| 1 | 2 |', '|', '\\|', '\r\n', '\r', '\t', '~~x~~', '<b>&"', '\u0000', 'café', 'e\u0301', '👩‍💻', 'שלום', '\u2028', 'words that run on past the point where a mark still waiting for its close is given up on, and on. '.repeat(4)]
const REAL = '## Heading\n\nSome **bold** and a [link](https://x.y/z) with `code`.\n\n- one\n- **two** and _three_\n  - nested\n\n```ts\nconst a = [1, 2]\nreturn a * 2 * 3\n```\n\n| Need | How |\n| --- | --- |\n| Water | Twice |\n\n> quote **here**\n> more\n\n1. x\n2. y\n\nEnd *it* now.\n'

export function answers(next: (n: number) => number, count: number): string[] {
	return Array.from({ length: count }, (_, i) => (i % 5 === 4 ? REAL.repeat(1 + next(3)) : Array.from({ length: 3 + next(50) }, () => PIECES[next(PIECES.length)]).join('')))
}
