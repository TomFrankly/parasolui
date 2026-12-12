import type { Component } from 'svelte'
import type { Audience } from '@parasolui/site'

/**
 * What the header (SiteTop.svelte) shows that the page's scripts set:
 * - `ThemeButton`: main.ts puts the kit's version here once the kit is on the page, and
 *   `themeAsked` says whether a click on the plain one asked for the picker meanwhile.
 * - `who` and `choose`: the Human / Agent switch's side, and what a pick does (page/audience.ts);
 *   `keepAddress` writes it into the address again once the phone menu's history entry is gone.
 */
export const top = $state<{ ThemeButton: Component<{ open?: boolean }> | null; themeAsked: boolean; who: Audience; choose: ((who: Audience) => void) | null; keepAddress: (() => void) | null }>({
	ThemeButton: null,
	themeAsked: false,
	who: 'human',
	choose: null,
	keepAddress: null,
})
