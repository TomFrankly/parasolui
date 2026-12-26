/**
 * The Chat demo's answers, written ahead of time. Each script is found by its suggested prompt
 * (`starter`) or by keywords in what was typed (`match`, tested against the message in lower case
 * with punctuation removed). Regenerate plays the next of `answers`. `tools` are steps shown before
 * the answer, as a model's tool calls are; each names the tool it uses (`kind`, a row of the Tools
 * menu under the input), and a step whose tool is off is left out.
 *
 * Every fact here is the kit's own (README.md, the landing page, the packages' docs). Keep it so.
 * The answers are read on phones and on desktops, so they have to be true on both: keys only under "with a keyboard".
 */
import type { ChatStarter } from '@parasolui/ui/chat'
import type { ToolKind } from './tools'

/** `kind`: the Tools menu's row the step uses (tools.ts). */
export type ScriptTool = { name: string; summary: string; icon?: string; detail?: string; kind: ToolKind }
export type Script = { id: string; starter?: ChatStarter; match: RegExp[]; tools?: ScriptTool[]; answers: string[] }

const REPO = 'https://github.com/TomFrankly/parasolui'

const INTRO: Script = {
	id: 'intro',
	starter: { text: 'What is Parasol UI?', icon: 'lucide:info' },
	match: [/\bparasol\b/, /\bwhat is (it|this)\b/, /\bkit\b/, /\b(about|overview|packages?)\b/],
	tools: [{ kind: 'web', name: 'Search docs', summary: '“Parasol UI”', icon: 'lucide:search', detail: 'Found 2 pages: `README.md` and `packages/ui/COMPONENTS.md`' }],
	answers: [
		`**Parasol UI** is an open-source kit for desktop-style web apps on Svelte 5: the kind of app that is mostly tables, boards and pages of text.

It comes as packages you can use together or one at a time:

| Package | What it gives you |
|:--|:--|
| \`@parasolui/ui\` | Components on Bits UI, and the desktop shell: sidebar, docked panes, command palette |
| \`@parasolui/views\` | Table, board, gallery, list and calendar views over one data source |
| \`@parasolui/editor\` | A block editor on ProseMirror |
| \`@parasolui/formula\` | A typed formula language and its editor |
| \`@parasolui/tokens\` | Design tokens and every theme |

There are also numbered **design rules**, and \`parasol-check\`, a linter that checks the ones a script can check.

It's early: the packages are 0.x and their APIs will change. It's MIT licensed.`,
		`Parasol UI is a set of parts for building apps that need tables, boards and rich text, made once and made to work well together. It's built on Svelte 5, TypeScript, Bits UI and Tailwind CSS 4.

## What's in it
- **A component kit** in the shadcn-svelte style, with a desktop shell around it
- **Data views**: table, board, gallery, list and calendar over the same rows
- **A block editor** with a \`/\` menu and writing modes
- **A formula language** for computed properties
- **Themes** made of plain CSS variables

## How it's kept consistent
The design rules are numbered and written down, and \`parasol-check\` lints any repo's Svelte, CSS and TypeScript against the ones a script can check.

The packages are 0.x and still changing, so expect the APIs to move.`,
	],
}

const VIEWS: Script = {
	id: 'views',
	starter: { text: 'What can the data views do?', icon: 'lucide:table' },
	match: [/\bviews?\b/, /\b(table|tables|board|boards|gallery|calendar|kanban)\b/, /\b(filter|filters|sort|sorts|group|groups|rows?|database|data)\b/],
	tools: [{ kind: 'web', name: 'Search docs', summary: '“data views”', icon: 'lucide:search', detail: 'Found 2 pages: `README.md` and the guide in `packages/views/src/index.ts`' }],
	answers: [
		`The data views (\`@parasolui/views\`) show one set of rows five ways:

- **Table** for comparing values by column
- **Board** for rows in columns, such as by status
- **Gallery** for rows you pick out by their picture
- **List** for rows you read down, like an inbox
- **Calendar** for rows with dates

## What every view has
Each view keeps its own filters, sorts and groups, saved as a view you can switch back to. Selection and undo come with it, and every row opens as a page.

## Where the rows come from
The views read and write through one small interface. Four kinds of source ship with the kit:

| Source | How it works |
|:--|:--|
| Static files | JSON on any static host, loaded in parts |
| An API | Rows page in from your server as the view scrolls |
| SQLite | A view's filters, sorts and groups become one SQL query |
| A sync engine | Writes go out as they happen, and rows changed elsewhere redraw in place |

You can write a source of your own, too. The **Database** and **Help desk** demos on this page are both built on the views.`,
	],
}

const EDITOR: Script = {
	id: 'editor',
	starter: { text: 'How does the block editor work?', icon: 'lucide:pen-line' },
	match: [/\beditor\b/, /\b(block|blocks|prosemirror|slash|markdown|writing|write|hemingway|paper|focus mode)\b/],
	answers: [
		`The block editor (\`@parasolui/editor\`) is a page of rich text built on ProseMirror.

## Writing
- Type \`/\` for the block menu: headings, lists, to-dos, quotes, callouts and more
- Markdown shortcuts work as you type, so \`## \` at the start of a line makes a heading
- Select text to format it
- Drag a block to move it, or open its menu to turn it into something else

## Writing modes
1. **Focus Mode**: the sidebar and side panes step away, leaving the page
2. **Hemingway Mode**: the paragraphs you're not in fade, and the line you're typing stays at one height. You can turn off Backspace and Delete, to write now and edit later
3. **Paper Mode**: the page becomes a sheet of paper on a desk

Try them in the **Notes** demo: they're in a note's ⋯ menu.`,
	],
}

const THEMES: Script = {
	id: 'themes',
	starter: { text: 'How do themes work?', icon: 'lucide:palette' },
	match: [/\b(theme|themes|dark|light|colors?|tokens?|css|style|styles|restyle)\b/],
	tools: [{ kind: 'files', name: 'Read file', summary: 'docs/design-tokens.md', icon: 'lucide:file-text', detail: 'Color roles, fills and their text, and the contrast floor every text color keeps in every theme.' }],
	answers: [
		`A theme is a set of CSS variables. Switch it and everything restyles at once: the kit's parts, your own markup that uses the tokens, and this chat.

## Where they come from
Colors, type, spacing, radii, shadows and motion are **design tokens**, kept as DTCG JSON in \`packages/tokens/tokens\`. One command writes the CSS and TypeScript from them:

\`\`\`bash
npm run tokens
\`\`\`

A color's token carries its contrast floor, and it's checked in every theme. The focus ring, for one:

\`\`\`json
"ring": {
	"$value": "{text.foreground-strong}",
	"$extensions": { "com.parasolui": { "contrast": { "min": 12, "on": "surfaces" } } }
}
\`\`\`

## In an app
\`createTheme\` remembers the choice, applies it as the page loads, and follows the device's light or dark mode while System is chosen:

\`\`\`ts
import { createTheme } from '@parasolui/ui/theme'

export const theme = createTheme({ key: 'my-app:theme' })
theme.set('dark')
\`\`\`

There are over thirty themes, from Light and Dark to Solarized, Nord, Gruvbox and Synthwave. To try one here, open **Settings** and choose **Appearance**.`,
	],
}

const FORMULA: Script = {
	id: 'formula',
	starter: { text: 'Write a formula for reading time', icon: 'lucide:sigma' },
	match: [/\b(formula|formulas|function|functions|reading time|compute|computed|calculate)\b/],
	tools: [{ kind: 'code', name: 'Run formula', summary: 'Words = 1,020', icon: 'lucide:play', detail: 'Result: “5 min read” (Text)' }],
	answers: [
		`Here's one for a page with a **Words** property, at 250 words a minute:

\`\`\`
ifs(Words < 250, "Under a minute", ceil(Words / 250) + " min read")
\`\`\`

In the formula editor, \`Words\` is a property chip: start typing its name and pick it from the list.

| Part | What it does |
|:--|:--|
| \`ifs(condition, value, …, fallback)\` | Returns the value after the first true condition, else the fallback |
| \`ceil(number)\` | Rounds up, so 1,020 words is 5 minutes rather than 4 |
| \`+ " min read"\` | Joins the number and the text |

A page of 1,020 words reads **5 min read**, and one of 100 words reads **Under a minute**.

The language is typed, and covers text, numbers, dates, lists and logic. The editor shows each function's docs as you type.`,
	],
}

const DEMO: Script = {
	id: 'demo',
	starter: { text: 'How does this demo reply?', icon: 'lucide:bot' },
	match: [/\b(demo|scripted|fake|model|llm|ai|gpt|claude|provider|api key|how do you work|are you real|reply|replies)\b/],
	answers: [
		`There's no model behind this chat. Every reply was written ahead of time, and a small script in your browser plays it back.

## What happens when you send
1. The script reads your message. A suggested prompt has its own answer; anything else is matched by keywords.
2. It waits a moment, as if thinking, and shows any tool steps.
3. It streams the answer a few words at a time, with a little jitter, so it reads like a real stream.

Nothing you type leaves this page. Your chats are kept in this browser's local storage, and **Reset to sample chats** in Settings puts the samples back.

## Where a real model would go
The app talks to one small interface:

\`\`\`ts
interface ChatEngine {
	send(messages: EngineMessage[], options?: { signal?: AbortSignal }): AsyncIterable<Chunk>
}
\`\`\`

A provider's streaming API fits behind \`send\`: turn its events into \`text\` and \`tool\` chunks, and pass \`signal\` on so **Stop** cancels the request. The kit's chat parts only draw what arrives; there's no provider code in the kit.`,
	],
}

const COMMANDS: Script = {
	id: 'commands',
	match: [/\b(commands?|shortcuts?|palette|keyboard|keys|hotkeys?|cmd k|ctrl k|command bar)\b/],
	answers: [
		`Every command is registered once in an \`ActionRegistry\`, with its name, its shortcut and when it applies. ⌘K, menus, tooltips and the shortcut sheet all read that one list, and people can change the keys.

\`\`\`ts
const actions = new ActionRegistry().register({
	id: 'chat.new',
	label: 'New chat',
	group: 'Conversation',
	keys: ['Mod+Shift+O'],
	run: newChat,
})
\`\`\`

\`Mod\` is ⌘ on a Mac and Ctrl elsewhere. Every demo on this page has its own: **New chat**, **Search chats** and **Regenerate** are some of this one's. With a keyboard, ⌘K (Ctrl+K) lists them all.`,
	],
}

const SETUP: Script = {
	id: 'setup',
	match: [/\b(install|installing|npm|setup|set up|get started|getting started|clone|use it|svelte app|vite)\b/],
	answers: [
		`You copy the kit into your app rather than installing it: start from the starter app and copy the packages it uses into a \`parasol\` folder beside it.

\`\`\`bash
git clone ${REPO} parasolui
mkdir my-app && cd my-app && git init
cp -R ../parasolui/apps/starter/. .
mkdir parasol
cp -R ../parasolui/packages/{tokens,ui,sources,uploads,tree,checks} parasol/
find parasol -name node_modules -prune -exec rm -rf {} +
git -C ../parasolui rev-parse HEAD > parasol/kit-commit.txt
npm install  # Node 24
npm run dev
\`\`\`

The starter is already wired up. In any Svelte app, the kit is a Vite plugin and a stylesheet:

\`\`\`ts
// vite.config.ts
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({ plugins: [svelte(), tailwindcss(), parasol()] })
\`\`\`

\`\`\`css
/* src/app.css */
@import 'tailwindcss' source('.');
@import '@parasolui/ui/styles/parasol.css';
\`\`\`

Then use the parts you need. \`packages/ui/COMPONENTS.md\` lists every one, with what it's for. To take a newer kit later, \`npm run kit:sync -- ../parasolui\` merges its changes into your copy.`,
	],
}

const CHAT: Script = {
	id: 'chat',
	match: [/\b(chat|chats|bubble|composer|stream|streaming|starters?|chatpane)\b/],
	answers: [
		`This demo is built from the kit's chat parts (\`@parasolui/ui/chat\`):

| Part | What it draws here |
|:--|:--|
| \`ChatPane\` | The log over the composer, and its scrolling: a new question eases to the top |
| \`ChatTurn\` | One question with its tool steps and answer |
| \`ChatBubble\` | Your message, with Copy and Rewind under it |
| \`ChatAnswer\` | The reply as Markdown, revealed at an even pace while it streams |
| \`ChatToolCall\` | A step like "Search docs", with its details behind a disclosure |
| \`ChatActions\` | Copy and Regenerate under a reply |
| \`ChatComposer\` | Where you type. Send turns into Stop while a reply is written |
| \`ChatStarters\` | The suggested prompts in a new chat |

The parts draw; the app sends and streams. Ask "How does this demo reply?" for where a real model would plug in.`,
	],
}

const ACCESS: Script = {
	id: 'access',
	match: [/\b(accessib\w*|a11y|screen readers?|axe|aria|focus)\b/],
	answers: [
		`Menus, lists, grids and dialogs move with the arrow keys and show where focus is. Every example in the docs goes through axe and an ARIA snapshot on every pull request.

In this chat, the answer area is a log, so a screen reader hears new replies. With a keyboard:
- **Tab** moves through the sidebar, the conversation and the composer
- **Enter** sends, **Shift+Enter** starts a new line, and **Esc** leaves the field
- ⌘K opens every command, each with its shortcut`,
	],
}

const LICENSE: Script = {
	id: 'license',
	match: [/\b(license|licence|mit|open source|free|cost|price|pricing)\b/],
	answers: [
		`Parasol UI is open source under the **MIT license**. The code is on GitHub at ${REPO}.

Issues and discussion are welcome there; read \`CONTRIBUTING.md\` before opening a pull request.`,
	],
}

const HELLO: Script = {
	id: 'hello',
	match: [/^(hi|hello|hey|hiya|howdy|good (morning|afternoon|evening))\b/],
	answers: [
		`Hi! I'm a scripted demo of Parasol UI's chat parts, with no model behind me. Ask me what Parasol UI is, about its data views, editor, themes or formulas, or how this demo makes its replies.`,
	],
}

/** The answer when nothing matches: honest about what this is, and what it can answer. */
export const FALLBACK: Script = {
	id: 'fallback',
	match: [],
	answers: [
		`I can't answer that one. This chat is a scripted demo: there's no model behind it, only answers written ahead of time, so it knows a handful of topics.

Try asking about:
- What Parasol UI is
- The data views
- The block editor
- Themes
- The formula language
- The command bar and shortcuts
- How this demo makes its replies`,
	],
}

/** In the order a tie between keyword matches goes: the narrower topics first, the overview last. */
export const SCRIPTS: Script[] = [DEMO, FORMULA, THEMES, EDITOR, VIEWS, COMMANDS, SETUP, CHAT, ACCESS, LICENSE, HELLO, INTRO]

/** The suggested prompts a new chat offers. */
export const STARTERS: ChatStarter[] = [INTRO, VIEWS, EDITOR, THEMES, FORMULA, DEMO].flatMap((s) => (s.starter ? [s.starter] : []))
