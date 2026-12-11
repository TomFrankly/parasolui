/**
 * The counters behind the count budgets (counts.spec.ts). `installCounters` runs in the
 * page before anything loads (page.addInitScript), so it wraps the DOM's own prototypes and the
 * shipped code carries no instrumentation. Every count is exact: the same run gives the same
 * numbers on any machine, so a budget can gate the normal suite.
 *
 * - rects       getBoundingClientRect, getClientRects: layout reads
 * - styles      getComputedStyle
 * - sizes       offset*, client*, scroll* width/height/top/left reads (each one can force layout)
 * - order       compareDocumentPosition
 * - attrReads   getAttribute
 * - attrWrites  attribute changes seen by a MutationObserver on the document
 * - nodes       elements and text nodes added or removed (the work a render does to the DOM)
 * - built       every node in the subtrees added, comments (Svelte's block anchors) included: the
 *               size of what a render builds, where `nodes` counts only each subtree's root
 * - text        text nodes whose text changed in place (a render that only updates values)
 * - frames      animation frames asked for
 * - restyled    elements whose style Chromium recalculated (UpdateLayoutTree's elementCount in a
 *               devtools.timeline trace); counted by the spec over CDP, not in the page
 *
 * Renders and store subscriptions aren't counted: a Svelte 5 component has no render pass to
 * wrap, and its effects write the DOM directly, so `nodes`, `text` and `attrWrites` stand for them.
 */
export type Counts = {
	rects: number
	styles: number
	sizes: number
	order: number
	attrReads: number
	attrWrites: number
	nodes: number
	built: number
	text: number
	frames: number
	restyled: number
}

export const COUNT_KEYS: (keyof Counts)[] = ['rects', 'styles', 'sizes', 'order', 'attrReads', 'attrWrites', 'nodes', 'built', 'text', 'frames', 'restyled']

export function installCounters() {
	const c: Record<string, number> = {}
	const rawFrame = window.requestAnimationFrame.bind(window)
	const zero = () => {
		for (const k of ['rects', 'styles', 'sizes', 'order', 'attrReads', 'attrWrites', 'nodes', 'built', 'text', 'frames']) c[k] = 0
	}
	zero()
	const wrap = (proto: object, name: string, key: string) => {
		const fn = (proto as Record<string, unknown>)[name] as (...a: unknown[]) => unknown
		;(proto as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) {
			c[key]++
			return fn.apply(this, args)
		}
	}
	wrap(Element.prototype, 'getBoundingClientRect', 'rects')
	wrap(Element.prototype, 'getClientRects', 'rects')
	wrap(Element.prototype, 'getAttribute', 'attrReads')
	wrap(Node.prototype, 'compareDocumentPosition', 'order')
	wrap(window, 'getComputedStyle', 'styles')
	wrap(window, 'requestAnimationFrame', 'frames')
	for (const [proto, names] of [
		[HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft']],
		[Element.prototype, ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft']],
	] as const) {
		for (const name of names) {
			const d = Object.getOwnPropertyDescriptor(proto, name)
			if (!d?.get) continue
			const get = d.get
			Object.defineProperty(proto, name, {
				...d,
				get(this: Element) {
					c.sizes++
					return get.call(this)
				},
			})
		}
	}
	new MutationObserver((records) => {
		const added = new Set<Node>()
		for (const r of records) {
			if (r.type === 'attributes') c.attrWrites++
			else if (r.type === 'characterData') c.text++
			else {
				c.nodes += r.addedNodes.length + r.removedNodes.length
				for (const node of r.addedNodes) added.add(node)
			}
		}
		// A node put into a subtree added in the same batch is counted once, with that subtree.
		for (const root of added) {
			let parent = root.parentNode
			while (parent && !added.has(parent)) parent = parent.parentNode
			if (parent) continue
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_ALL)
			do c.built++
			while (walker.nextNode())
		}
	}).observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
	;(window as unknown as { __counts: unknown }).__counts = {
		reset: zero,
		read: () => ({ ...c }),
		// The spec's own waits, which aren't counted.
		frame: rawFrame,
	}
}
