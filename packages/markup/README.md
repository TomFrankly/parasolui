# @parasolui/markup

Markup mode, for an app's dev build. Turn it on with Option-Shift-M (Alt+Shift+M) and a toolbar sits over the running app:

- **Text**: type over any words in place.
- **Inspect**: every word a part carries (tooltips and labels too), with the file and line that wrote it.
- **Tooltips**: every tooltip on screen at once, to change or add one.
- **Note**: pin a note, with a screenshot, to any part.
- **Style**: try a font, size, color or any CSS property live.

**Copy for Claude** puts every mark on the clipboard as one note. **Send** hands the notes to the app (`configureMarkup({ send })`), which can make them tasks or pass them to an agent.

## Use it

```ts
// vite.config.ts
import { parasol } from '@parasolui/ui/vite'
import { markup } from '@parasolui/markup/vite'
export default defineConfig({ plugins: [svelte(), tailwindcss(), parasol(), markup()] })
```

```svelte
<!-- the app's root -->
<script lang="ts">
	import { MarkupMode } from '@parasolui/markup'
</script>

<MarkupMode app="My app" />
```

The plugin works on the dev server only. It answers the source search (`/__markup/find`, same-origin only; `markup({ paths })` narrows it) and tags each element with `data-parasol-src="<file>:<line>"`. A build carries none of it, and `MarkupMode` stays off outside dev builds unless `enabled` says otherwise.

It's built from `@parasolui/ui`'s parts (button, select, switch, number field, tooltips), so an app needs `@parasolui/ui` too. `packages/ui/COMPONENTS.md` lists every export under "Dev tools".
