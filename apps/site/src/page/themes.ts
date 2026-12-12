/**
 * The themes the landing page offers: every theme in the kit's tokens, in the groups the kit's own
 * theme picker shows (`themeGroups` in @parasolui/ui/theme, made the same way from each theme's
 * `category`; that module needs Svelte, so the build reads the tokens directly).
 */
import { themeInfo, themes, type Theme } from '@parasolui/tokens/themes'

export const OFFERED: Theme[] = [...themes]

const LABELS: Record<string, string> = { standard: 'Standard', highContrast: 'High contrast', community: 'Community', playful: 'Playful' }

export const GROUPS: { id: string; label: string; themes: Theme[] }[] = (() => {
	const groups = new Map<string, Theme[]>()
	for (const t of OFFERED) {
		const c = (themeInfo[t] as { category?: string }).category ?? 'other'
		groups.set(c, [...(groups.get(c) ?? []), t])
	}
	return [...groups].map(([id, list]) => ({ id, label: LABELS[id] ?? 'Other', themes: list }))
})()
