/**
 * The section's own theme and look, for its Theme menu: they apply to the example alone, never to
 * <html>, so a pick here leaves the rest of the page as it is.
 *
 * The kit's ThemeState and LookState put what they show on <html> and remember it under a key.
 * These are the same states with `apply` aimed at the example instead, and their choice kept in
 * memory only (nothing is saved: with `store: 'changes'` and the defaults never written, nothing
 * reaches localStorage).
 *
 * - The theme follows the page's (the site's one theme state) until one is picked here, and a new
 *   pick for the page takes over from it again; the look stays as it is. Its classes
 *   are the ones the kit's theme cards scope a theme with (ThemeSwatch: `light-mode`, or
 *   `ui-lab-<id>` once that theme's file has loaded), put on the example's box by the component.
 * - The look starts as Floating, and its attributes go on the shell's frame (applyLook on an
 *   element makes it a look root), so only this shell takes it.
 */
import { applyLook, LOOK_DEFAULT, LOOK_PRESETS, LookState, type Look } from '@parasolui/ui/look'
import { loadThemeSheet, themeSheetLoaded, ThemeState, type ThemeChoice } from '@parasolui/ui/theme'
import { themeInfo, type Theme } from '@parasolui/tokens/themes'
import { untrack } from 'svelte'
import { theme as site } from '../../demos/notes/theme.svelte'

/** Floating, the kit's default look in that layout (its sidebar sits on the window). */
export const START_LOOK: Look = { ...LOOK_DEFAULT, layout: 'float', sidebarTone: 'window' }
/** The kit's Islands preset (no shadow under the cards). */
export const ISLANDS: Partial<Look> = LOOK_PRESETS.find((p) => p.id === 'islands')?.look ?? { layout: 'islands', shadow: 'none' }

export function scopedAppearance() {
	const own = $state<{ picked: ThemeChoice | null; painted: Theme | null; look: Look; frame: HTMLElement | null }>({ picked: null, painted: null, look: { ...START_LOOK }, frame: null })

	// The state's fields are set up only after the kit's constructor has run (and called `apply`),
	// so what these read and write is kept out here, in `own`.
	class ExampleTheme extends ThemeState {
		override get choice(): ThemeChoice {
			return own.picked ?? site.choice
		}
		override set(choice: ThemeChoice) {
			this.trying = null
			own.picked = choice
			void this.apply()
		}
		/** Loads the shown theme's file and then paints it on the example (the component reads `painted`). */
		override apply(): Promise<void> {
			const shown = this.shown
			if (themeSheetLoaded(shown)) {
				this.failed = null
				own.painted = shown
				return Promise.resolve()
			}
			return loadThemeSheet(shown).then((ok) => {
				if (this.shown !== shown) return
				this.failed = ok ? null : shown
				own.painted = shown
			})
		}
	}
	const theme = new ExampleTheme({ key: 'parasolui-site:shell-theme', store: 'changes' })

	class ExampleLook extends LookState {
		override get current(): Look {
			return own.look
		}
		override get shown(): Look {
			return own.look
		}
		override set(patch: Partial<Look>) {
			const next = { ...own.look, ...patch }
			// Floating or Inset puts the sidebar on the window, as the kit's look does.
			if ((next.layout === 'float' || next.layout === 'inset') && next.sidebarTone !== 'window') next.sidebarTone = 'window'
			own.look = next
			this.apply()
		}
		override apply() {
			if (own.frame) applyLook(own.look, own.frame, theme.shown)
		}
	}
	const look = new ExampleLook({ key: 'parasolui-site:shell-look', fallback: START_LOOK, store: 'changes', theme })

	// A theme picked for the whole page reaches the example too.
	let pageChoice = untrack(() => site.choice)
	$effect(() => {
		const choice = site.choice
		if (choice === pageChoice) return
		pageChoice = choice
		untrack(() => {
			own.picked = null
			void theme.apply()
		})
	})

	return {
		theme,
		look,
		/** The classes that scope the theme to the example's box, and its color scheme. */
		get scope(): { class: string; scheme: 'light' | 'dark' } | null {
			const t = own.painted
			if (!t) return null
			const scheme = themeInfo[t].scheme === 'dark' ? 'dark' : 'light'
			return { class: t === 'light' ? 'light-mode' : `ui-lab-${t} ${scheme}-mode`, scheme }
		},
		/** The shell's frame, the look root: the look goes on it from now on (the look's own effect puts it there). */
		attach(frame: HTMLElement) {
			untrack(() => (own.frame = frame))
			return () => untrack(() => {
				if (own.frame === frame) own.frame = null
			})
		},
	}
}
