/**
 * The header's Human / Agent switch. Human is the page; Agent shows only a prompt to paste into a
 * coding agent. The choice is `data-for="agent"` on <html> (page.css shows and hides the parts) and
 * `?for=agent` in the address, so it can be linked: index.html's first script reads the address
 * before the first paint, so a linked Agent page never flashes the Human one.
 *
 * It is a radio group: one Tab stop, the arrow keys move and pick, as the demo tabs do.
 */
type Who = 'human' | 'agent'

const root = document.documentElement
/** The header's switch, and the phone menu's copy of it: both show and change the same choice. */
const groups = [...document.querySelectorAll<HTMLElement>('.lp-for')]
const radios = groups.flatMap((g) => [...g.querySelectorAll<HTMLButtonElement>('[role=radio]')])
const still = matchMedia('(prefers-reduced-motion: reduce)')

const current = (): Who => (root.dataset.for === 'agent' ? 'agent' : 'human')

/** The Agent page's script (its prompt and the box that fills it in), asked for only once Agent is shown. */
const loadAgent = (focus = false): void => void import('./agent').then((agent) => agent.showAgent(focus))

function mark(who: Who) {
	for (const radio of radios) {
		const on = radio.dataset.who === who
		radio.setAttribute('aria-checked', String(on))
		radio.tabIndex = on ? 0 : -1
	}
}

function choose(who: Who, focus = false) {
	if (who === current()) return focus && who === 'agent' ? loadAgent(true) : undefined
	if (who === 'agent') root.dataset.for = 'agent'
	else delete root.dataset.for
	mark(who)
	const url = new URL(location.href)
	if (who === 'agent') url.searchParams.set('for', 'agent')
	else url.searchParams.delete('for')
	history.replaceState(history.state, '', url)
	if (who === 'agent') loadAgent(focus)
	// The new page fades in from the top; the header (and the switch in it) stays put.
	window.scrollTo(0, 0)
	if (still.matches) return
	root.removeAttribute('data-for-fade')
	void root.offsetWidth
	root.setAttribute('data-for-fade', '')
}

if (current() === 'agent') loadAgent()
// The hero's Build with an agent: the Agent view, ready to type in.
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-show-agent]')) {
	link.addEventListener('click', (event) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return
		event.preventDefault()
		choose('agent', true)
	})
}
if (groups.length) {
	mark(current())
	for (const radio of radios) radio.addEventListener('click', () => choose(radio.dataset.who as Who))
	for (const group of groups)
		group.addEventListener('keydown', (event) => {
			const own = [...group.querySelectorAll<HTMLButtonElement>('[role=radio]')]
			const at = own.indexOf(document.activeElement as HTMLButtonElement)
			const to = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: own.length - 1 }[event.key]
			if (at < 0 || to === undefined) return
			event.preventDefault()
			const radio = own[(to + own.length) % own.length]
			radio.focus()
			choose(radio.dataset.who as Who)
		})
	root.addEventListener('animationend', (event) => {
		if ((event.target as Element).matches?.('main')) root.removeAttribute('data-for-fade')
	})
}
