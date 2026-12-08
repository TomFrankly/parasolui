/**
 * How many checks fail right now (with the draft), for the sidebar's Checks row. It runs every token
 * check in every theme and reads the whole catalog, so the window loads it once it's idle.
 */
import { entries } from './catalog'
import { statusOf } from './checks.svelte'

const list = entries.filter((e) => e.kind === 'check')
export default () => list.filter((e) => statusOf(e).tone === 'error').length
