import { getAllContexts } from 'svelte'

/** What Bits UI calls the state of each part's root in Svelte's context. */
type Root = 'Menu.Root | Menu.Sub' | 'Popover.Root' | 'Select.Root | Combobox.Root' | 'Dialog.Root | AlertDialog.Root' | 'Tooltip.Root'
type Box<T> = { current: T }
type Contexts = Map<unknown, unknown>

/** The state Bits UI keeps under `name`, from whichever component above this one set it last. More than one with a copy of Bits UI beside the kit's: each has a name of its own. */
function bitsState<Opts>(name: string, contexts: Contexts = getAllContexts()): (Opts | undefined)[] {
	return [...(contexts as Map<unknown, { opts?: Opts } | undefined>)].filter(([key]) => typeof key === 'symbol' && key.description === name).map(([, state]) => state?.opts)
}

/**
 * Whether the popup this content belongs to is open (LatePortal draws nothing of it before it first is).
 * Asks the Bits root the content is really in, whoever drew it: the kit's own, or an app's. With no
 * such root to ask, or no telling which it is, yes: it's drawn at once, as Bits draws it. Call during init.
 */
export function rootOpen(root: Root): () => boolean {
	const found = bitsState<{ open?: Box<boolean> }>(root)
	const open = found.length === 1 ? found[0]?.open : undefined
	return () => !open || open.current
}

/** Where Bits UI's portals go by default: its BitsConfig's `defaultPortalTo`, else `body`. */
export function bitsPortalTo(contexts: Contexts): () => Element | string {
	const [config] = bitsState<{ defaultPortalTo?: Box<Element | string | undefined> }>('BitsConfig', contexts)
	return () => config?.defaultPortalTo?.current ?? 'body'
}
