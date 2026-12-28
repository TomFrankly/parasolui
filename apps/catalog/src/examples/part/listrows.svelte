<!--
  A mail app's inbox: the view is a narrow List beside a wide page. The list's row options
  (Layout settings: Picture side, Beside title, Lines, Preview) make each row the sender with the
  time at the end of the line, the subject under it, and the opening words of the mail under that,
  with the sender's picture at the start. `viewMin={240}` lets the list go that narrow beside the
  page, and `pageWidth` lets the page take the rest. Drag the page's edge to see it narrow.
  `triage` turns on the triage keys, as in Gmail: J and K step down and up, and Delete selects the
  next mail (and opens it, if the deleted one was open).

  One line, below: `list: { inline: true }` puts each row's properties at the end of the title's
  line, for a view placed in a page. That view has its own tab icon (`icon`), and `filterBar={false}`
  leaves out the filter chips under its toolbar: the Filter button still counts its one rule.

  Hide empty lines, last: `list: { lines: 3, preview: 'note', titleLines: 2, hideEmptyLines: true }`
  is a task list as Todoist draws it. A row has the title, its note and its values, three lines at
  most, and one with no note or no value is a line shorter.

  Title lines, before it: with Lines on Auto a row's properties wrap as they need, and
  `list: { titleLines: 2 }` (Layout settings' Title lines) cuts a long title after two lines.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'from', name: 'From', type: 'text', primary: true },
		{ id: 'subject', name: 'Subject', type: 'text' },
		{ id: 'received', name: 'Received', type: 'date' },
		{ id: 'body', name: 'Message', type: 'text' },
		{ id: 'photo', name: 'Photo', type: 'image' },
	]
	// Initials on a tint, as a mail app draws a sender without a photo.
	const avatar = (name: string, hue: number) =>
		`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="hsl(${hue} 45% 55%)"/><text x="20" y="25" font-family="system-ui" font-size="15" font-weight="600" fill="white" text-anchor="middle">${name.split(' ').map((w) => w[0]).join('')}</text></svg>`)}`
	const MAIL: [string, string, string, string, number][] = [
		['Priya Shah', 'Notes from Thursday’s review', '2026-11-23T09:42', 'Thanks for walking us through the new views. Three things came up that I wanted to write down before I forget.', 210],
		['Marcus Lee', 'Invoice 1042', '2026-11-23T08:15', 'Attached is the invoice for October. Let me know if the hours look right to you.', 30],
		['Ana Ruiz', 'Lunch on Friday?', '2026-11-22T17:03', 'Are you around on Friday? There’s a new place by the station I’ve been meaning to try.', 140],
		['Tom Becker', 'Re: list pane widths', '2026-11-22T11:20', 'At 240px the dates still fit, and the subject cuts cleanly. I think we can ship it.', 260],
		['Studio Ops', 'Your weekly summary', '2026-11-21T07:00', 'Here’s what happened in your workspace this week: 12 pages edited, 4 new views.', 0],
		['Jun Park', 'Photos from the offsite', '2026-11-20T19:45', 'Finally got through them all. The ones from the lake came out especially well.', 90],
	]
	const source = new MemorySource(
		FIELDS,
		MAIL.map(([from, subject, received, body, hue], i) => ({ id: `m${i + 1}`, values: { from, subject, received, body, photo: { src: avatar(from, hue) } } })),
	)
	const view = $state(
		makeView(FIELDS, {
			name: 'Inbox',
			kind: 'list',
			gallery: { size: 'm', cover: 'photo', fit: 'cover', showNames: false },
			list: { picture: 'start', aside: 'received', lines: 3, preview: 'body' },
			fields: FIELDS.map((f) => ({ id: f.id, hidden: f.id === 'body' || f.id === 'photo' || f.id === 'received' })),
		}),
	)

	// One line a row (`inline`), as a view placed in a page: its own tab icon, no filter chips.
	const TASKS: Field[] = [
		{ id: 'task', name: 'Task', type: 'text', primary: true },
		{ id: 'due', name: 'Due', type: 'date' },
		{ id: 'owner', name: 'Owner', type: 'text' },
		{ id: 'done', name: 'Done', type: 'checkbox' },
	]
	const TODO: [string, string, string, boolean][] = [
		['Send the invoice', '2026-11-24', 'Marcus', false],
		['Book the offsite room', '2026-11-25', 'Ana', false],
		['Reply to Priya’s notes', '2026-11-25', 'Tom', false],
		['Sort the lake photos', '2026-11-27', 'Jun', false],
		['Renew the domain', '2026-11-20', 'Tom', true],
	]
	const tasks = new MemorySource(
		TASKS,
		TODO.map(([task, due, owner, done], i) => ({ id: `t${i + 1}`, values: { task, due, owner, done } })),
	)
	const taskView = $state(
		makeView(TASKS, {
			name: 'This week',
			kind: 'list',
			icon: 'lucide:list-todo',
			list: { inline: true },
			filters: [{ id: 'open', field: 'done', op: 'unchecked' }],
			fields: TASKS.map((f) => ({ id: f.id, hidden: f.id === 'done' })),
		}),
	)

	// Lines on Auto with Title lines 2: a long title ends in "…" after its second line.
	const READING: Field[] = [
		{ id: 'title', name: 'Title', type: 'text', primary: true },
		{ id: 'site', name: 'Site', type: 'text' },
		{ id: 'minutes', name: 'Minutes', type: 'number' },
	]
	const ARTICLES: [string, string, number][] = [
		['How small teams keep a design system consistent across a dozen apps without a dedicated maintainer or a weekly sync meeting', 'Field Notes', 12],
		['Why lists beat tables on a phone', 'Interface Weekly', 4],
		['A long look at how mail apps decide what goes in a row, from the sender’s name to the first words of the message and the time it came in', 'The Margin', 18],
	]
	const reading = new MemorySource(
		READING,
		ARTICLES.map(([title, site, minutes], i) => ({ id: `a${i + 1}`, values: { title, site, minutes } })),
	)
	const readingView = $state(makeView(READING, { name: 'Reading list', kind: 'list', list: { titleLines: 2 } }))

	// Three lines at most, and only the ones a row has something for.
	const ERRANDS: Field[] = [
		{ id: 'title', name: 'Title', type: 'text', primary: true },
		{ id: 'when', name: 'When', type: 'date' },
		{ id: 'note', name: 'Note', type: 'text' },
	]
	const TODOS: [string, string, string][] = [
		['Return the library books', '2026-11-24', 'The one about bridges can be renewed once more.'],
		['Buy stamps', '', ''],
		['Call the plumber', '2026-11-26', ''],
		['Plan the garden', '', 'Tomatoes by the fence, herbs near the door.'],
	]
	const errands = new MemorySource(
		ERRANDS,
		TODOS.map(([title, when, note], i) => ({ id: `e${i + 1}`, values: { title, ...(when && { when }), ...(note && { note }) } })),
	)
	const errandView = $state(
		makeView(ERRANDS, {
			name: 'Errands',
			kind: 'list',
			list: { lines: 3, preview: 'note', titleLines: 2, hideEmptyLines: true },
			fields: ERRANDS.map((f) => ({ id: f.id, hidden: f.id === 'note' })),
		}),
	)
</script>

<div class="h-[30rem] overflow-hidden rounded-lg border">
	<ViewHost {source} {view} triage viewMin={240} pageWidth={{ default: 520, min: 320, max: 4000 }} paneId="catalog-listrows" />
</div>

<h3 class="text-title mt-4 mb-2 font-medium">One line</h3>
<div class="h-[15rem] overflow-hidden rounded-lg border" data-testid="example-list-inline">
	<ViewHost source={tasks} view={taskView} filterBar={false} paneId="catalog-listrows-inline" />
</div>

<h3 class="text-title mt-4 mb-2 font-medium">Title lines</h3>
<div class="h-[15rem] w-[22rem] max-w-full overflow-hidden rounded-lg border" data-testid="example-list-title-lines">
	<ViewHost source={reading} view={readingView} paneId="catalog-listrows-title-lines" />
</div>

<h3 class="text-title mt-4 mb-2 font-medium">Hide empty lines</h3>
<div class="h-[22rem] w-[26rem] max-w-full overflow-hidden rounded-lg border" data-testid="example-list-hide-empty">
	<ViewHost source={errands} view={errandView} paneId="catalog-listrows-hide-empty" />
</div>
