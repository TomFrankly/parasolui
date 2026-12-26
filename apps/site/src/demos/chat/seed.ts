/**
 * The chats every visitor starts with, dated back from the moment they are first loaded (`ago`, in
 * minutes) so the sidebar's date groups have something in each. Answers that a prompt also gets are
 * the scripts' own.
 */
import { SCRIPTS, type Script, type ScriptTool } from './scripts'

export type SeedTurn = { question: string; answer: string; tools?: ScriptTool[] }
export type SeedChat = { title: string; ago: number; turns: SeedTurn[] }

const script = (id: string): Script => SCRIPTS.find((s) => s.id === id)!
/** A turn whose question and answer are a script's. */
const asked = (question: string, id: string): SeedTurn => ({ question, answer: script(id).answers[0], tools: script(id).tools })

const HOUR = 60
const DAY = 24 * HOUR

export const SEED: SeedChat[] = [
	{
		title: 'Reading time formula',
		ago: 35,
		turns: [
			asked('Write a formula for reading time', 'formula'),
			{
				question: 'Can it show hours for really long ones?',
				answer: `Yes: add a step to the \`ifs\`. Conditions are checked in order, so the first one that's true wins:

\`\`\`
ifs(
	Words < 250, "Under a minute",
	Words < 15000, ceil(Words / 250) + " min read",
	round(Words / 15000, 1) + " hr read"
)
\`\`\`

\`round(number, 1)\` keeps one decimal place, so 20,000 words reads **1.3 hr read** and 30,000 reads **2 hr read**.`,
			},
		],
	},
	{
		title: 'Themes and dark mode',
		ago: 3 * HOUR + 10,
		turns: [
			asked('How do themes work?', 'themes'),
			{
				question: 'Does the rest of the page follow the theme too?',
				answer: `Yes. The theme goes on \`<html>\` as a class, so anything styled with the tokens follows it, this landing page included.

Pick one from **Theme** at the foot of the sidebar, or choose **Set theme…** in the command palette and pick one there. **System** follows your computer's light or dark mode.`,
			},
		],
	},
	{
		title: 'A board for a reading list',
		ago: DAY + 2 * HOUR,
		turns: [
			{
				question: 'I want a reading list I can drag between To read, Reading and Finished. Which view should I use?',
				answer: `A **board**, grouped by a choice property:

1. Add a **Status** property of the choice type, with the options *To read*, *Reading* and *Finished*.
2. Add a board view and group it by **Status**. Each option becomes a column.
3. Drag a card to another column to change its status.

Every card opens as a page, so a book can hold your notes too. The same rows can have a **table** view beside the board, for sorting by author or page count, with its own filters and sorts.`,
			},
			{
				question: 'Can each column have a different color?',
				answer: `Yes. Each choice option has a color, and the views draw the option in it. Pick the colors where you edit the property's options.`,
			},
		],
	},
	{
		title: 'Custom keyboard shortcuts',
		ago: 3 * DAY + 5 * HOUR,
		turns: [
			{ question: 'How do I add a keyboard shortcut to a command?', answer: script('commands').answers[0] },
			{
				question: 'Can people change the keys themselves?',
				answer: `Yes. \`ShortcutSettings\` is a Settings page with every action in a table: its name, its shortcut and any conflicts.

- Click a row to record a new shortcut, and press **Esc** to cancel
- ⌘, Ctrl or Alt is required, so a stray letter can't take over a key
- Keys the browser keeps (⌘T, ⌘W, ⌘Q) and keys another action already has are refused, with the reason under the row

There's a Mac / Windows switch, too, since each platform keeps its own shortcuts.`,
			},
		],
	},
	{
		title: 'Trying Parasol UI',
		ago: 9 * DAY,
		turns: [asked('How do I get started?', 'setup')],
	},
	{
		title: 'Hemingway Mode',
		ago: 18 * DAY + 4 * HOUR,
		turns: [
			{
				question: "What's Hemingway Mode?",
				answer: `A writing mode in the block editor for getting a draft down without stopping to fix it:

- The paragraphs you're not in fade, so the one you're writing stands out
- The line you're typing stays at one height on the screen, and the page scrolls under it
- You can turn off Backspace and Delete, and moving the caret back, so the only way is forward

Turn it on from a note's ⋯ menu in the **Notes** demo, or from the command palette.`,
			},
		],
	},
	{
		title: 'Is it open source?',
		ago: 46 * DAY,
		turns: [asked('Is Parasol UI free to use?', 'license')],
	},
]
