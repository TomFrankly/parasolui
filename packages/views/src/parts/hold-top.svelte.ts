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
