/**
 * Puts `text` typed in a BrowserWait into the arrived picker's own search (the first search field
 * in `within`), caret at its end, so no key pressed while the picker loaded is lost.
 */
import { tick } from 'svelte'

export async function handOver(within: HTMLElement | null, text: string): Promise<void> {
	if (!text) return
	await tick()
	const search = within?.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) return
	search.value = text
	search.dispatchEvent(new Event('input', { bubbles: true }))
	search.focus()
	search.setSelectionRange(text.length, text.length)
}
