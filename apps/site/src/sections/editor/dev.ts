/**
 * The section's dev page: the kit's styles, a theme from `?theme=` (as the site sets it, on <html>),
 * and the section mounted as the page mounts it: in a bare box (no border, background or clipping)
 * `?w=` wide (1120 by default) and the frame's `?h=` (480) plus the control row's 56px tall.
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
box.style.cssText = `--lp-editor-controls:56px;width:100%;max-width:${q.get('w') ?? 1120}px;height:calc(${q.get('h') ?? 480}px + var(--lp-editor-controls));margin:0 auto;display:flex`
if (q.get('below')) document.getElementById('spacer')!.style.height = '120vh'

mount(Section, { target: box })
