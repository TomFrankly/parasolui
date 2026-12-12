import type { Component } from 'svelte'

/**
 * The header's Theme button (SiteTop.svelte): main.ts puts the kit's version here once the kit is
 * on the page, and says whether a click on the plain one asked for the picker meanwhile.
 */
export const top = $state<{ ThemeButton: Component<{ open?: boolean }> | null; themeAsked: boolean }>({ ThemeButton: null, themeAsked: false })
