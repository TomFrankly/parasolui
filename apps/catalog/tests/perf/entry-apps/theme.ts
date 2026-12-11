// The Theme button and nothing else, for theme-menu.spec.ts: its picker loads apart from it.
// `?look` opens it on the Customize look page as the page loads, as an app's Customize… does.
// `?later` holds the app's first content (as a view still loading its rows does), so the picker
// loads only on intent.
import { mount } from 'svelte'
import { ThemeMenu } from '@parasolui/ui/theme-picker'
import { createTheme } from '@parasolui/ui/theme'
import { createLook } from '@parasolui/ui/look'
import { holdFirstContent } from '@parasolui/ui/host'
import './theme.css'

const theme = createTheme({ key: 'entry-theme:theme', fallback: 'light' })
const look = createLook({ key: 'entry-theme:look', theme })
const query = new URLSearchParams(location.search)
const onLook = query.has('look')
if (query.has('later')) holdFirstContent()
mount(ThemeMenu, { target: document.getElementById('app')!, props: { theme, look, align: 'start', ...(onLook ? { open: true, page: 'look' as const } : {}) } })
