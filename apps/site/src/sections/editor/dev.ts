/**
 * The section's dev page: the kit's styles, a theme from `?theme=` (as the site sets it, on <html>),
 * and the section mounted in a box of `?w=` by `?h=` (1120 by 480 by default), the page's size.
 */
import '../../kit.css'
import { mount } from 'svelte'
import { createTheme, type ThemeChoice } from '@parasolui/ui/theme'
import Section from './Section.svelte'

const q = new URLSearchParams(location.search)
const theme = createTheme({ key: 'parasolui-site:editor-dev-theme', darkClass: true })
theme.set((q.get('theme') ?? 'light') as ThemeChoice)

document.body.style.cssText = 'margin:0;padding:24px 16px;background:var(--background);color:var(--foreground);font-family:system-ui,sans-serif'
const box = document.getElementById('box')!
box.style.cssText = `width:100%;max-width:${q.get('w') ?? 1120}px;height:${q.get('h') ?? 480}px;margin:0 auto;border:1px solid var(--border);border-radius:12px;overflow:hidden`
if (q.get('below')) document.getElementById('spacer')!.style.height = '120vh'

mount(Section, { target: box })
