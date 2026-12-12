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

/**
 * How far past the screen a layout draws while rows come in parts (px), in place of the window's
 * overscan (600). Each part redraws the rows drawn, those past the screen as much as those on it:
 * scrolled down a sorted table, the 600 px past it were most of what each part cost to paint.
 */
const FILLING_OVERSCAN = 200
/** What one frame of letting the rest out may cost once the rows are in (ms): under a long task (50 ms), with room. */
const LET_OUT_MS = 30
/** The first frame's step (px past the screen on each side), before what one costs is known, and the least one. */
const LET_OUT_FIRST = 100
const LET_OUT_LEAST = 40

/**
 * For RowWindow's `windowed` and `overscanNow`: while rows come in parts, only the items near the
 * screen, FILLING_OVERSCAN past it, whatever their count, as each part would otherwise draw and
 * repaint every item of a short layout (a search's first matches) and every row far past the screen.
 * Once they're all in, the layout draws the rest a step a frame until it draws what it would have
 * (its overscan, or every item of a short layout), not all of it in one long frame. Each step is
 * sized by what the last one cost, from its frame to the next, to cost about LET_OUT_MS: a fixed
 * number of items a frame was 100 ms and more on a slow CPU. Call as a layout is made, before its window.
 */
export function windowWhileFilling(model: () => ViewModel, win: () => Pick<RowWindow<{ key: string }>, 'range' | 'count' | 'threshold' | 'overscan'>): { windowed: () => boolean; overscan: () => number | null } {
	let easing = $state(false)
	let margin = $state(FILLING_OVERSCAN)
	$effect(() => {
		if (model().filling) {
			easing = true
			margin = FILLING_OVERSCAN
			return
		}
		if (!untrack(() => easing)) return
		const w = win()
		let frame = 0
		let step = LET_OUT_FIRST
		let last = 0
		const go = (now: number) => {
			// The last step's frame took `spent`: the next is as many px as cost LET_OUT_MS at that rate, at most twice as many.
			if (last) step = Math.max(LET_OUT_LEAST, Math.min(2 * step, (step * LET_OUT_MS) / Math.max(1, now - last)))
			last = now
			const r = w.range
			const at = untrack(() => margin)
			if ((r.start === 0 && r.end >= w.count) || (w.count > w.threshold && at >= w.overscan)) {
				easing = false
				return
			}
			margin = Math.min(at + step, w.count > w.threshold ? w.overscan : Infinity)
			frame = requestAnimationFrame(go)
		}
		frame = requestAnimationFrame(go)
		return () => cancelAnimationFrame(frame)
	})
	return {
		windowed: () => model().filling || easing,
		overscan: () => (model().filling || easing ? margin : null),
	}
}
