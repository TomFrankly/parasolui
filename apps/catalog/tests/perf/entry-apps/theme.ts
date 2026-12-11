// The Theme button and nothing else, for theme-menu.spec.ts: its picker loads apart from it.
// `?look` opens it on the Customize look page as the page loads, as an app's Customize… does.
import { mount } from 'svelte'
import { ThemeMenu } from '@parasolui/ui/theme-picker'
import { createTheme } from '@parasolui/ui/theme'
import { createLook } from '@parasolui/ui/look'
import './theme.css'

const theme = createTheme({ key: 'entry-theme:theme', fallback: 'light' })
const look = createLook({ key: 'entry-theme:look', theme })
const onLook = new URLSearchParams(location.search).has('look')
mount(ThemeMenu, { target: document.getElementById('app')!, props: { theme, look, align: 'start', ...(onLook ? { open: true, page: 'look' as const } : {}) } })
