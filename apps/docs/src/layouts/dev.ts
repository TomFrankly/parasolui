/**
 * The dev page for the layouts in docs/guides/app-layout.md, which quotes these files and shows
 * pictures of them. On the docs' dev server, at /docs/src/layouts/dev.html:
 *
 *   ?layout=ThreePanes      the file to show (OnePage by default)
 *   &theme=warmStudio       a kit theme
 *   &press=<selector>       pressed once it shows; more than one are pressed in turn
 */
import './layouts.css'
import { mount, type Component } from 'svelte'
import type { Theme } from '@parasolui/tokens/themes'
import { theme } from './theme'

const layouts = import.meta.glob<{ default: Component }>('./{OnePage,ThreePanes,DetailsPane,Views,ViewsBeside}.svelte')
const q = new URLSearchParams(location.search)
const wanted = q.get('theme')
if (wanted) theme.set(wanted as Theme)

const load = layouts[`./${q.get('layout') ?? 'OnePage'}.svelte`]
if (!load) throw new Error(`No layout by that name: ${Object.keys(layouts).join(', ')}`)
mount((await load()).default, { target: document.getElementById('app')! })

/** A press as a mouse makes it, at the element's middle: some rows act on the pointer, not on `click`. */
function press(el: HTMLElement) {
	const { left, top, width, height } = el.getBoundingClientRect()
	const at = { bubbles: true, cancelable: true, clientX: left + width / 2, clientY: top + height / 2, pointerType: 'mouse', isPrimary: true, detail: 1 }
	for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, at))
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
for (const selector of q.getAll('press')) {
	await pause(600)
	while (!document.querySelector(selector)) await pause(50)
	press(document.querySelector<HTMLElement>(selector)!)
}
