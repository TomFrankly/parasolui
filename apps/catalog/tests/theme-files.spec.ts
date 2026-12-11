// Only the theme on screen (packages/ui/src/theme-sheets.ts) must draw every theme exactly as every theme up front
// did, whichever order the files land in: a theme's file goes before the page's CSS (base.css), after a reload and
// after a switch alike, and an app's CSS may load the kit's later still. For every theme, every custom property on
// <html> and on elements that carry a theme (its `-mode` class, with and without Light's or Dark's, its UI Lab column,
// and plain Light and Dark scopes) is compared with @parasolui/tokens' all-themes CSS, the theme file both before and
// after base.css. The cascade decides this, so it runs in Chromium on the generated files alone.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

const generated = resolve(import.meta.dirname, '../../../packages/tokens/generated')
const read = (file: string) => readFileSync(resolve(generated, file), 'utf8')
const boot = JSON.parse(read('theme-boot.json')) as { themes: string[]; dark: string[]; base: string[] }
const everyTheme = read('tokens.css') + read('aliases.css') + read('hues.css')
const base = read('base.css')

test.describe.configure({ mode: 'parallel' })

for (const theme of boot.themes) {
	test(`${theme} draws the same from its own file as with every theme up front`, async ({ page }) => {
		const dark = boot.dark.includes(theme)
		const mode = dark ? 'dark-mode' : 'light-mode'
		const own = boot.base.includes(theme) ? '' : read(`themes/${theme}.css`)
		const probe = () =>
			page.evaluate(
				({ theme, mode, isBase }) => {
					const root = document.documentElement
					// What ThemeState puts on <html>.
					root.className = [mode, theme !== 'light' && `parasol-${theme}`, !isBase && `${theme}-mode`].filter(Boolean).join(' ')
					const scope = theme === 'light' ? 'light-mode' : `${theme}-mode`
					document.body.innerHTML = [scope, `${scope} ${mode}`, `ui-lab-${theme}`, 'light-mode', 'dark-mode', 'ui-lab-dark'].map((c) => `<div class="${c}"></div>`).join('')
					const names = new Set<string>()
					const walk = (rules: CSSRuleList) => {
						for (const rule of rules) {
							// The marker that says which CSS this is (base.css's own) isn't a token.
							if (rule instanceof CSSStyleRule) for (const p of rule.style) if (p.startsWith('--') && p !== '--parasol-theme-files') names.add(p)
							if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules)
						}
					}
					for (const sheet of document.styleSheets) walk(sheet.cssRules)
					const out: Record<string, string> = {}
					for (const [i, el] of [root, ...document.body.children].entries()) {
						const style = getComputedStyle(el)
						for (const p of names) out[`${i === 0 ? 'html' : el.className} ${p}`] = style.getPropertyValue(p).trim()
					}
					return out
				},
				{ theme, mode, isBase: boot.base.includes(theme) },
			)
		await page.setContent(`<style>${everyTheme}</style>`)
		const want = await probe()
		await page.setContent(`<style>${own}</style><style>${base}</style>`)
		expect(await probe(), 'theme file before base.css').toEqual(want)
		await page.setContent(`<style>${base}</style><style>${own}</style>`)
		expect(await probe(), 'theme file after base.css').toEqual(want)
	})
}
