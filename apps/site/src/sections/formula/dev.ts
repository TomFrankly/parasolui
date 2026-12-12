/** The formula cell alone, in a box of the cell's size, for working on it. */
import '../../kit.css'
import { mount } from 'svelte'
import type { Theme } from '@parasolui/tokens/themes'
import { theme } from '../../demos/notes/theme.svelte'
import Section from './Section.svelte'

const q = new URLSearchParams(location.search)
const box = document.getElementById('box')!
box.style.width = `${Number(q.get('w')) || 720}px`
box.style.height = `${Number(q.get('h')) || 400}px`
const pin = q.get('theme')
if (pin) {
	theme.pinned = pin as Theme
	void theme.apply()
}
mount(Section, { target: box })
