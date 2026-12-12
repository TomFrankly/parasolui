/**
 * What the header's Human / Agent switch (@parasolui/site's AudienceSwitch, in SiteTop.svelte) does.
 * Human is the page; Agent shows only a prompt to paste into a coding agent. The choice is
 * `data-for="agent"` on <html> (page.css shows and hides the parts) and `?for=agent` in the address,
 * so it can be linked: index.html's first script reads the address before the first paint, so a
 * linked Agent page never flashes the Human one.
 */
import type { Audience as Who } from '@parasolui/site'
import { top } from './top.svelte'

const root = document.documentElement
const still = matchMedia('(prefers-reduced-motion: reduce)')

const current = (): Who => (root.dataset.for === 'agent' ? 'agent' : 'human')

/** The Agent page's script (its prompt and the box that fills it in), asked for only once Agent is shown. */
const loadAgent = (focus = false): void => void import('./agent').then((agent) => agent.showAgent(focus))

/** Writes the choice into the address (`?for=agent`), so it can be linked and survives a reload. */
function keepAddress() {
	const url = new URL(location.href)
	if (current() === 'agent') url.searchParams.set('for', 'agent')
	else url.searchParams.delete('for')
	if (url.href !== location.href) history.replaceState(history.state, '', url)
}

function choose(who: Who, focus = false) {
	if (who === current()) return focus && who === 'agent' ? loadAgent(true) : undefined
	if (who === 'agent') root.dataset.for = 'agent'
	else delete root.dataset.for
	top.who = who
	keepAddress()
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
top.who = current()
top.choose = (who) => choose(who)
// A pick in the phone menu wrote the menu's history entry, which closing it takes away: write it again.
top.keepAddress = keepAddress
root.addEventListener('animationend', (event) => {
	if ((event.target as Element).matches?.('main')) root.removeAttribute('data-for-fade')
})
