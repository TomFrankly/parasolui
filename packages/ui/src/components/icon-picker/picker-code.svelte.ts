/**
 * The icon picker's code (its icon sets and the Upload and Link browsers), fetched the first time
 * an EditableIcon is pointed at or opened, so a page of editable icons carries only the icons.
 * `picker.current` is the component once it's in (reactive).
 */
import type IconPicker from './icon-picker.svelte'

let current = $state.raw<typeof IconPicker>()
let loading: Promise<unknown> | undefined

export const picker = {
	get current() {
		return current
	},
	preload() {
		loading ??= import('./icon-picker.svelte').then(
			(m) => (current = m.default),
			(err) => {
				loading = undefined
				console.error("The icon picker didn't load", err)
			},
		)
	},
}
