// The Theme button and nothing else, for theme-menu.spec.ts: its picker loads apart from it.
// `?look` opens it on the Customize look page as the page loads, as an app's Customize… does.
// `?later` holds the app's first content (as a view still loading its rows does), so the picker
// loads only on intent. `?others` adds what else a page has: a button after it ("Elsewhere", which
// counts its presses) and a second Theme menu, another popover. `?in=dialog|popover|menu` puts the
// menu inside that layer instead (theme-nested.svelte).
import { mount } from 'svelte'
import { ThemeMenu } from '@parasolui/ui/theme-picker'
import { createTheme } from '@parasolui/ui/theme'
import { createLook } from '@parasolui/ui/look'
import { holdFirstContent } from '@parasolui/ui/host'
import ThemeNested from './theme-nested.svelte'
import './theme.css'

const theme = createTheme({ key: 'entry-theme:theme', fallback: 'light' })
const look = createLook({ key: 'entry-theme:look', theme })
const query = new URLSearchParams(location.search)
const onLook = query.has('look')
if (query.has('later')) holdFirstContent()
const app = document.getElementById('app')!
const inside = query.get('in') as 'dialog' | 'popover' | 'menu' | null
if (inside) mount(ThemeNested, { target: app, props: { theme, kind: inside } })
else mount(ThemeMenu, { target: app, props: { theme, look, align: 'start', ...(onLook ? { open: true, page: 'look' as const } : {}) } })
if (query.has('others')) {
	const elsewhere = Object.assign(document.createElement('button'), { textContent: 'Elsewhere' })
	elsewhere.dataset.testid = 'elsewhere'
	elsewhere.dataset.presses = '0'
	elsewhere.onclick = () => (elsewhere.dataset.presses = String(Number(elsewhere.dataset.presses) + 1))
	app.append(elsewhere)
	mount(ThemeMenu, { target: app, props: { theme, align: 'start' } })
}
