/**
 * Makes a row that isn't a <button> (an option in a listbox, a card on a board) act when it is
 * clicked or when Enter or Space is pressed on it. The row keeps its own role and its own fill.
 */
import type { Attachment } from 'svelte/attachments'

export function press(run: () => void): Attachment<HTMLElement> {
	return (node) => {
		const onkeydown = (event: KeyboardEvent) => {
			if (event.target !== node || (event.key !== 'Enter' && event.key !== ' ')) return
			event.preventDefault()
			run()
		}
		node.addEventListener('click', run)
		node.addEventListener('keydown', onkeydown)
		return () => {
			node.removeEventListener('click', run)
			node.removeEventListener('keydown', onkeydown)
		}
	}
}
