/**
 * Pages a copy of the catalog adds beside its own, from a folder the kit doesn't ship: src/private/,
 * loaded by App.svelte when it's there. Each page gets a sidebar row, an address (`#/<id>/…`) and
 * the window's usual handling; the folder can add a section to every entry's page and a dialog to
 * the window too. Without the folder the catalog is the same, less those rows.
 */
import type { Component } from 'svelte'
import type { IconName } from '@parasolui/ui/icons'
import type { Entry } from './catalog'

export type ExtraPage = {
	/** Its view id and address: `#/<id>`. */
	id: string
	label: string
	icon: IconName
	/** What its sidebar row counts. */
	count?: () => string | number | undefined
	/** The page, loaded when it's first shown. */
	load: () => Promise<{ default: Component<{ onmenu?: () => void }> }>
	/** The rest of its address after `#/<id>/`, when the page keeps its own (else the selected id it owns). */
	address?: () => string | null
	/** Reads the rest of its address back. */
	read?: (rest: string | null) => void
	/** Whether a selected id is one of its own, so the address keeps it. */
	owns?: (id: string) => boolean
}

export type Extras = {
	/** The sidebar section its pages are in. */
	section: string
	pages: ExtraPage[]
	/** A section on every entry's page (EntryDetail.svelte). */
	entry?: Component<{ entry: Entry }>
	/** Drawn with the window's own dialogs. */
	overlay?: Component
}

class ExtrasStore {
	current = $state.raw<Extras | null>(null)
	#added = new Map<string, () => void>()
	page(view: string): ExtraPage | undefined {
		return this.current?.pages.find((p) => p.id === view)
	}
	add(x: Extras) {
		this.current = x
		for (const run of this.#added.values()) run()
	}
	/** Runs `run` when pages are added (the window reads its address again, which may name one); a second `run` for the same key replaces the first. */
	onAdd(key: string, run: () => void) {
		this.#added.set(key, run)
	}
}

export const extras = new ExtrasStore()
