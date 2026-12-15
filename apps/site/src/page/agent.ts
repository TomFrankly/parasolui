/**
 * The Agent page's prompt and its "Describe your app" box. Loaded by audience.ts the first time
 * Agent is shown, so the Human page never asks for it.
 *
 * - The prompt (`#agent-prompt`, plain text in index.html, so it reads with scripts off) is split
 *   into one block per line, each hanging under its own indent or list marker: a wrapped line of
 *   code or a list row stays lined up on a phone.
 * - Its "The app: […]" line follows the box: what's written there (as Markdown) replaces the
 *   bracketed placeholder, which comes back when the box is empty. Copy prompt copies the prompt's
 *   text (main.ts), so it copies the description too.
 * - The description is kept in localStorage (as the editor's Markdown), and shows in the prompt
 *   before the editor has loaded.
 * - The box is the kit's block editor (AgentBrief.svelte), loaded with the kit's styles, and Back
 *   over the card (AgentBack.svelte) goes to the Human page.
 */
const KEY = 'parasolui-site:agent-brief'
const APP = 'The app: '

const prompt = document.getElementById('agent-prompt')
const box = document.getElementById('agent-brief')
const hint = box?.querySelector('.lp-agent-hint')?.textContent?.trim() ?? ''
const label = document.getElementById('agent-brief-label')?.textContent?.trim() ?? 'Describe your app'

function read(): string {
	try {
		return localStorage.getItem(KEY) ?? ''
	} catch {
		return ''
	}
}
function keep(text: string) {
	try {
		if (text) localStorage.setItem(KEY, text)
		else localStorage.removeItem(KEY)
	} catch {
		// Storage off (a private window): the description lasts until the page closes.
	}
}

/** The prompt's lines as blocks, and the span holding "The app:" line's placeholder. */
function split(pre: HTMLElement): { slot: HTMLElement; blank: string } | undefined {
	const lines = (pre.textContent ?? '').split('\n')
	let slot: HTMLElement | undefined
	let blank = ''
	const out = lines.map((line, i) => {
		const row = document.createElement('span')
		row.className = 'lp-agent-line'
		const hang = /^( *)(- |\d+\. )?/.exec(line)![0].length
		if (hang) row.style.setProperty('--hang', String(hang))
		const end = i < lines.length - 1 ? '\n' : ''
		if (!slot && line.startsWith(APP)) {
			slot = document.createElement('span')
			blank = line.slice(APP.length)
			slot.textContent = blank
			row.append(APP, slot, end)
		} else row.textContent = line + end
		return row
	})
	pre.replaceChildren(...out)
	return slot && { slot, blank }
}

/**
 * The description as the prompt shows it: the editor's Markdown less its backslashes, which only keep
 * a typed `*` or `_` from reading as emphasis (`user\_id`). An agent reads `user_id` either way.
 */
const plain = (markdown: string) => markdown.replace(/\\([!-/:-@[-`{-~])/g, '$1')

let shown = false
/** Puts the cursor in the "Describe your app" box, once it's in. */
function focusBox() {
	requestAnimationFrame(() => box?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus({ preventScroll: true }))
}

/** Fills in the prompt and loads the box, once; `focus` then puts the cursor in it (the hero's Build with an agent). */
export async function showAgent(focus = false) {
	if (shown) return focus ? focusBox() : undefined
	if (!prompt || !box) return
	shown = true
	const parts = split(prompt)
	const fill = (text: string) => {
		if (parts) parts.slot.textContent = plain(text) || parts.blank
	}
	const saved = read()
	fill(saved)
	const [{ mount }, { default: AgentBrief }, { default: AgentBack }] = await Promise.all([import('svelte'), import('./AgentBrief.svelte'), import('./AgentBack.svelte'), import('../kit.css')])
	const back = document.getElementById('agent-back')
	if (back) mount(AgentBack, { target: back })
	box.replaceChildren()
	mount(AgentBrief, {
		target: box,
		props: {
			initial: saved,
			placeholder: hint,
			label,
			onchange: (text: string) => {
				fill(text)
				keep(text)
			},
		},
	})
	if (focus) focusBox()
}
