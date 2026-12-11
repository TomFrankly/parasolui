import { untrack } from 'svelte'
import type { RowWindow } from '@parasolui/ui/list'
import type { ViewModel } from '../view-model.svelte'

/**
 * While rows come in parts (DataSource `loading`), a part sorted in above the screen would push
 * the rows on it down, a part at a time: the row at the top of the screen is put back where it
 * was after each. `under` is how much of the top the layout covers (a sticky header), so the row
 * held is the first one seen, not one behind the header: a part sorted in just after a hidden row
 * would push every row seen down. Scrolled to the very top, new rows above show. Call as a layout
 * is made.
 */
export function holdTopWhileFilling(model: () => ViewModel, win: Pick<RowWindow<{ key: string }>, 'scrollTop' | 'topKey' | 'toKey'>, under: () => number = () => 0) {
	let top: { key: string; into: number } | null = null
	// Before the new order is drawn: back to the row that was at the top.
	$effect.pre(() => {
		void model().order
		const t = top
		if (t) untrack(() => win.toKey(t.key, t.into))
	})
	// After each scroll and each part: the row at the top now.
	$effect(() => {
		void win.scrollTop
		const vm = model()
		void vm.order
		top = vm.filling ? untrack(() => win.topKey(under())) : null
	})
}

/** How many more items a frame a short layout draws as it stops being windowed (`windowWhileFilling`). */
const LET_OUT = 16

/**
 * For RowWindow's `windowed`: only the items near the screen while rows come in parts, as each
 * part would otherwise draw and repaint every row of a short layout (a search's first matches).
 * Once they're all in, a short layout draws the rest LET_OUT a frame on each side (`spread`)
 * until every item is drawn, not all of them in one long frame. Call as a layout is made, before
 * its window.
 */
export function windowWhileFilling(model: () => ViewModel, win: () => Pick<RowWindow<{ key: string }>, 'on' | 'range' | 'count' | 'threshold' | 'spread'>): () => boolean {
	let easing = $state(false)
	$effect(() => {
		if (model().filling) {
			easing = true
			return
		}
		if (!untrack(() => easing)) return
		const w = win()
		let frame = 0
		const step = () => {
			const r = w.range
			if (w.count > w.threshold || !w.on || (r.start === 0 && r.end >= w.count)) {
				w.spread = 0
				easing = false
				return
			}
			w.spread += LET_OUT
			frame = requestAnimationFrame(step)
		}
		frame = requestAnimationFrame(step)
		return () => cancelAnimationFrame(frame)
	})
	return () => model().filling || easing
}
