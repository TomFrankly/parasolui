import type { ViewModel } from '../view-model.svelte'

/**
 * The view's search has matched nothing: the layout shows NoMatches alone, and no New row, as a row
 * added there wouldn't match either. A view its filters alone emptied keeps New.
 */
export const searchMissed = (vm: ViewModel) => !!vm.view.search.trim() && !vm.empty && !(vm.positional ? vm.order.length : vm.result.rows.length)
