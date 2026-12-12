/**
 * The Chat demo's dev page, for working on it before (or without) the page listing it: the kit's
 * styles and the demo in a frame like the hero's, `?w=` by `?h=` (1120 × 640 by default). `?theme=`
 * shows a kit theme without remembering it (the site's own choice is left alone). `?below=1` starts the
 * frame under the fold, so a mount that scrolled the page or took focus would show.
 */
import '../../kit.css'
import { mount } from 'svelte'
import type { Theme } from '@parasolui/tokens/themes'
import { theme } from '../notes/theme.svelte'
import App from './App.svelte'

const q = new URLSearchParams(location.search)
const pinned = q.get('theme')
if (pinned) {
	theme.pinned = pinned as Theme
	void theme.apply()
}

document.body.style.cssText = 'margin:0;padding:16px;background:var(--background);color:var(--foreground);font-family:system-ui,sans-serif'
const box = document.getElementById('box')!
box.className = 'bg-background text-foreground'
box.style.cssText = `width:min(100%, ${q.get('w') ?? 1120}px);height:${q.get('h') ?? 640}px;margin:0 auto;display:flex;overflow:hidden;position:relative;border:1px solid var(--border);border-radius:12px`

if (q.get('below')) box.style.marginTop = '120vh'

mount(App, { target: box })
