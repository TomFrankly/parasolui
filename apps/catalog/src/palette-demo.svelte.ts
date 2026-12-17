// palette-data: the demo's swatches and patterns, drawn as pictures (content, not UI colour)
/**
 * A registry for part:commandpalette's example: everything the palette can show, on made-up
 * commands, so the example (and commandpalette.spec.ts) can try it without changing the
 * catalog's own ⌘K.
 *
 * - aliases: an app-wide table (`aliases`) beside an action's own.
 * - pages: Open a colour (a list with a preview pane, pictures drawn), Pick a pattern (tiles).
 * - `first`: Back to the last document. `noRecent`: Delete everything.
 * - context: while "cells" are selected, their actions lead in place of Recent.
 * - no-match rows: New document named …, Ask for it.
 * - a search page: Search documents (⌘⇧F) answers what's typed from the documents' text (⌘↵ opens a
 *   found one in a new tab, `Item.alt`), with the
 *   line that matched in the preview; before anything is typed it lists the recent ones.
 */
import { ActionRegistry, type Item } from '@parasolui/ui/actions'

export const demo = $state({ selected: 0, ran: '', open: false, at: null as string | null })

const DOCS: [string, string][] = [
	['Quarterly plan', 'Ship the sync engine by March. Hire two designers. Cut the onboarding to three screens.'],
	['Meeting notes', 'Talked through the sync engine delays. Maya owns the design hiring. Next review on Friday.'],
	['Budget', 'Designers: two hires at the senior band. Travel stays flat. The onboarding study needs a small fund.'],
	['Reading list', 'The Design of Everyday Things. Shape Up. A Pattern Language for the onboarding rework.'],
	['Launch checklist', 'Freeze the copy. Run the onboarding study. Check sync on a slow network before the launch.'],
]
/** The documents whose name or text has every word typed, names first, with the sentence that matched. */
function searchDocs(q: string): Item[] {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean)
	const has = (t: string) => words.every((w) => t.toLowerCase().includes(w))
	return DOCS.filter(([name, text]) => has(`${name} ${text}`))
		.sort(([a], [b]) => Number(has(b)) - Number(has(a)))
		.map(([name, text]) => {
			const line = text.split(/(?<=\.) /).find((l) => words.some((w) => l.toLowerCase().includes(w))) ?? text
			return { id: name.toLowerCase(), label: name, icon: 'lucide:file-text', hint: line, run: did(name), alt: { label: 'Open in new tab', run: did(`${name} in a new tab`) }, preview: { title: name, text } }
		})
}

const did = (what: string) => () => (demo.ran = what)

const HUES: [string, number][] = [
	['Red', 0], ['Orange', 28], ['Amber', 42], ['Yellow', 54], ['Lime', 84], ['Green', 130], ['Teal', 172], ['Cyan', 190],
	['Sky', 204], ['Blue', 220], ['Indigo', 240], ['Violet', 262], ['Purple', 280], ['Pink', 320], ['Rose', 345], ['Slate', 215],
]
/** How many pictures have been drawn, for the spec to see that they are drawn once and ahead. */
export const draws = { count: 0 }

function canvas(w: number, h: number) {
	const c = document.createElement('canvas')
	c.width = w
	c.height = h
	return [c, c.getContext('2d')!] as const
}

/** A swatch of a hue at five lightnesses. */
function swatch(hue: number, sat: number) {
	return (max = 320) => {
		draws.count++
		const [c, g] = canvas(max, Math.round((max * 3) / 4))
		const band = c.width / 5
		for (let i = 0; i < 5; i++) {
			g.fillStyle = `hsl(${hue} ${sat}% ${30 + i * 12}%)`
			g.fillRect(i * band, 0, band + 1, c.height)
		}
		return c.toDataURL()
	}
}

const PATTERNS = ['Stripes', 'Checks', 'Dots', 'Waves', 'Grid', 'Diagonal', 'Rings', 'Bricks', 'Zigzag', 'Plaid', 'Herringbone', 'Confetti', 'Steps', 'Tiles', 'Weave']

/** A pattern drawn small, in the pattern's own hue. */
function pattern(name: string, n: number) {
	return (max = 320) => {
		draws.count++
		const [c, g] = canvas(max, Math.round((max * 3) / 4))
		g.fillStyle = `hsl(${n * 24} 40% 92%)`
		g.fillRect(0, 0, c.width, c.height)
		g.fillStyle = g.strokeStyle = `hsl(${n * 24} 60% 45%)`
		g.lineWidth = c.width / 60
		const step = c.width / (6 + (n % 4))
		for (let x = 0; x < c.width + c.height; x += step) {
			if (name === 'Dots' || name === 'Confetti') for (let y = step / 2; y < c.height; y += step) g.fillRect(x, y, step / 3, step / 3)
			else if (name === 'Rings') {
				g.beginPath()
				g.arc(c.width / 2, c.height / 2, x / 2, 0, Math.PI * 2)
				g.stroke()
			} else {
				g.beginPath()
				g.moveTo(x, 0)
				g.lineTo(n % 2 ? x - c.height : x, c.height)
				g.stroke()
			}
		}
		return c.toDataURL()
	}
}

export const paletteDemo = new ActionRegistry({
	aliases: { 'doc.export': ['download', 'save as'], 'cell.shuffle': ['random'] },
	context: () => (demo.selected ? { label: demo.selected === 1 ? 'Cell 5' : `${demo.selected} cells`, ids: ['cell.shuffle', 'cell.clear', 'cell.merge', 'doc.missing'] } : null),
})
	.register(
		{ id: 'doc.new', label: 'New document', group: 'Document', icon: 'lucide:plus', keys: ['Mod+Alt+N'], run: did('New document') },
		{
			id: 'doc.search',
			label: 'Search documents',
			group: 'Document',
			icon: 'lucide:file-search',
			keys: ['Mod+Shift+F'],
			page: () => DOCS.slice(0, 3).map(([name, text]) => ({ id: name.toLowerCase(), label: name, group: 'Recent', icon: 'lucide:file-text', run: did(name), preview: { title: name, text } })),
			search: searchDocs,
			run: () => (demo.at = 'doc.search'),
		},
		{ id: 'doc.export', label: 'Export', group: 'Document', icon: 'lucide:upload', aliases: ['print'], run: did('Export') },
		{ id: 'doc.delete', label: 'Delete everything', group: 'Document', icon: 'lucide:trash-2', noRecent: true, run: did('Delete everything') },
		{ id: 'cell.shuffle', label: 'Shuffle the cells', group: 'Cells', icon: 'lucide:wand-2', aliases: ['mix'], run: did('Shuffle the cells') },
		{ id: 'cell.clear', label: 'Clear the cells', group: 'Cells', icon: 'lucide:eraser', enabled: () => demo.selected > 0, run: did('Clear the cells') },
		{ id: 'cell.merge', label: 'Merge the cells', group: 'Cells', icon: 'lucide:layers', enabled: () => demo.selected > 1, run: did('Merge the cells') },
		{
			id: 'style.colour',
			label: 'Open a color',
			group: 'Style',
			icon: 'lucide:palette',
			page: () =>
				HUES.map(([name, hue], i) => ({
					id: name.toLowerCase(),
					label: name,
					hint: `${hue}°`,
					aliases: i === 0 ? ['crimson'] : undefined,
					run: did(`Color ${name}`),
					preview: { title: name, image: swatch(hue, name === 'Slate' ? 15 : 70), text: `The ${name.toLowerCase()} ramp, five steps from dark to light.`, facts: [['Hue', `${hue}°`], ['Steps', '5']] },
				})),
			run: did('Open a color'),
		},
		{
			id: 'style.pattern',
			label: 'Pick a pattern',
			group: 'Style',
			icon: 'lucide:layout-grid',
			pageView: 'tiles',
			page: async () => PATTERNS.map((name, n) => ({ id: name.toLowerCase(), label: name, hint: n % 3 ? undefined : 'new', run: did(`Pattern ${name}`), preview: { title: name, image: pattern(name, n) } })),
			run: did('Pick a pattern'),
		},
	)

paletteDemo.provide('documents', (): Item[] => [
	{ id: 'doc:last', label: 'Back to Quarterly plan', icon: 'lucide:undo-2', first: true, hint: 'edited 2m ago', run: did('Back to Quarterly plan') },
	{ id: 'doc:notes', label: 'Meeting notes', group: 'Documents', icon: 'lucide:file-text', run: did('Meeting notes') },
	{ id: 'doc:budget', label: 'Budget', group: 'Documents', icon: 'lucide:file-text', run: did('Budget') },
	{ id: 'doc:interviews', label: 'Onboarding interviews', group: 'Documents', icon: 'lucide:file-text', hint: 'Research / Onboarding study / Round two / Interviews / Transcripts', run: did('Onboarding interviews') },
])
paletteDemo.provideNoMatch((q) => [
	{ id: 'nomatch:new', label: `New document named “${q}”`, icon: 'lucide:plus', run: did(`New document named ${q}`) },
	{ id: 'nomatch:ask', label: 'Ask for it in feedback', icon: 'lucide:message-square-plus', run: did('Ask for it') },
])
