/**
 * The ⌘K palette in a file of its own, so App.svelte can load it apart from the first screen
 * (importing all of `@parasolui/ui/desktop` that way would keep the palette in with the shell).
 */
export { CommandPalette } from '@parasolui/ui/desktop'
