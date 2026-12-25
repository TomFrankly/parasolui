import { defineConfig, type Plugin } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { svelteTesting } from '@testing-library/svelte/vite'
import { parasol } from '@parasolui/ui/vite'
import { timeLimits } from './vitest-time-limits'

/** @parasolui/tasks' pages read `virtual:tasks` (its Vite plugin): here an empty board, which a test mocks with its own. */
const emptyBoard = {
	name: 'empty-task-board',
	resolveId: (id: string) => (id === 'virtual:tasks' ? '\0virtual:tasks' : null),
	load: (id: string) => (id === '\0virtual:tasks' ? `export default []\nexport const config = ${JSON.stringify({ app: 'test', url: '/__test/tasks', event: 'test:tasks', checksLinks: false })}` : null),
}

/** Added here, not in `test.reporters`, which would replace the reporters Vitest picks for a terminal, CI or an agent. */
const warnNearLimit: Plugin = {
	name: 'time-limits',
	configureVitest: ({ vitest }) => void vitest.config.reporters.push(timeLimits()),
}

export default defineConfig({
	plugins: [svelte(), svelteTesting(), parasol(), emptyBoard, warnNearLimit],
	test: {
		globals: true,
		environment: 'jsdom',
		setupFiles: ['./vitest-setup.js'],
		// Playwright's specs (apps/*/tests) run with `playwright test`, not here.
		exclude: ['.claude/**', '**/node_modules/**', '**/dist/**', '.import/**', 'apps/*/tests/**'],
	},
})
