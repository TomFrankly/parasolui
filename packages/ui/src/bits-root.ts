import { getAllContexts } from 'svelte'

/** What Bits UI calls the state of each part's root in Svelte's context. */
type Root = 'Menu.Root | Menu.Sub' | 'Popover.Root' | 'Select.Root | Combobox.Root' | 'Dialog.Root | AlertDialog.Root' | 'Tooltip.Root'
type Box<T> = { current: T }
type Contexts = Map<unknown, unknown>

/** The state Bits UI keeps under `name`, from whichever component above this one set it last. */
function bitsState<Opts>(name: string, contexts: Contexts = getAllContexts()): Opts | undefined {
	for (const [key, state] of contexts as Map<unknown, { opts?: Opts } | undefined>) if (typeof key === 'symbol' && key.description === name) return state?.opts
}

/**
 * Whether the popup this content belongs to has been open yet (LatePortal draws nothing of it before).
 * Asks the Bits root the content is really in, whoever drew it: the kit's own, or an app's. With no
 * such root to ask, yes: it's drawn at once, as Bits draws it. Call during init.
 */
export function onceOpen(root: Root): () => boolean {
	const open = bitsState<{ open?: Box<boolean> }>(root)?.open
	return once(() => !open || open.current)
}

/** Whether `is()` has been true yet. */
export function once(is: () => boolean): () => boolean {
	let was = false
	return () => (was ||= is())
}

/** Where Bits UI's portals go by default: its BitsConfig's `defaultPortalTo`, else `body`. */
export function bitsPortalTo(contexts: Contexts): () => Element | string {
	const config = bitsState<{ defaultPortalTo?: Box<Element | string | undefined> }>('BitsConfig', contexts)
	return () => config?.defaultPortalTo?.current ?? 'body'
}
