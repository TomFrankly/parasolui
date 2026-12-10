// The Data views section alone, in a box of its size on the page (560px tall, 480 on a phone).
// `?theme=dark` (or any kit theme's id) puts that theme on <html> through the kit's theme state,
// as the page does; nothing is remembered.
import { mount } from 'svelte'
import '../../kit.css'
import { createTheme } from '@parasolui/ui/theme'
import Section from './Section.svelte'

const theme = new URLSearchParams(location.search).get('theme')
if (theme) createTheme({ key: 'data-views-dev:theme', darkClass: true }).preview(theme as Parameters<ReturnType<typeof createTheme>['preview']>[0])
mount(Section, { target: document.getElementById('box')! })
