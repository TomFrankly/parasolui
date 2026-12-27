<!--
  A calendar view: a team's plans by Start, running to End. Drag a plan to another day (its end
  moves with it; ⌘Z puts it back), click one to open it, press + on a day to add one there. Days
  with more plans than room say "+N more". Week, 3 days and Day show the hours: plans with a time
  sit at it; drag one to another time, drag its bottom edge to change its end, or drag on an empty
  slot to add a plan there. Plans are coloured by Team (Layout settings → Color by); those with no
  team take the theme's colour. The bar's first button opens the sidebar: every plan by day, and a
  click goes to it. Read-only shows the same calendar with no dragging.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { addDays, todayKey } from '@parasolui/ui/date-picker'
	import { Label } from '@parasolui/ui/label'
	import { Switch } from '@parasolui/ui/switch'

	const uid = $props.id()
	const FIELDS: Field[] = [
		{ id: 'plan', name: 'Plan', type: 'text', primary: true },
		{ id: 'start', name: 'Start', type: 'date' },
		{ id: 'end', name: 'End', type: 'date' },
		{
			id: 'team',
			name: 'Team',
			type: 'choice',
			options: [
				{ id: 'design', label: 'Design', hue: 'violet' },
				{ id: 'eng', label: 'Engineering', hue: 'blue' },
				{ id: 'people', label: 'People', hue: 'green' },
				{ id: 'launch', label: 'Launch', hue: 'orange' },
			],
		},
	]
	const today = todayKey()
	// A plan: its name, its team, its start (days from today), its end, and its times (`HH:mm`) when it has them.
	const PLANS: [string, string | null, number, number?, string?, string?][] = [
		['Design review', 'design', 0],
		['Offsite', null, 2, 4],
		['Ship 2.4', 'launch', 5],
		['Write release notes', 'launch', 5],
		['Fix the sync bug', 'eng', 5],
		['Plan Q1', null, 5],
		['Hiring loop', 'people', -3, -1],
		['Demo day for the new onboarding flow and the sync fixes', 'launch', 9],
		['Stand-up notes', 'eng', -6],
		['1:1 with Sam', 'people', 0, 0, '10:00', '10:30'],
		['Sprint planning', 'eng', 1, 1, '13:00', '14:30'],
		['Interview', 'people', 1, 1, '13:30', '14:30'],
		['Stand-up', 'eng', -1, -1, '09:15', '09:30'],
	]
	const at = (day: number, time?: string) => (time ? `${addDays(today, day)}T${time}` : addDays(today, day))
	const rows = () => PLANS.map(([plan, team, from, to, t1, t2], i) => ({ id: `r${i + 1}`, values: { plan, team, start: at(from, t1), end: to === undefined ? null : at(to, t2) } }))
	const editable = new MemorySource(FIELDS, rows())
	const fixed = new MemorySource(FIELDS, rows())
	fixed.can.edit = false
	fixed.can.addRow = false

	const view = $state(makeView(FIELDS, { name: 'Team plans', kind: 'calendar' }))
	view.calendar = { field: 'start', end: 'end', color: 'team' }
	let readOnly = $state(false)
</script>

<div class="demo">
	<div class="bar">
		<Switch id="{uid}-ro" bind:checked={readOnly} data-testid="calendar-read-only" />
		<Label for="{uid}-ro">Read-only</Label>
	</div>
	<div class="view" data-testid="calendar-example">
		{#key readOnly}
			<ViewHost source={readOnly ? fixed : editable} {view} paneId="example-calendar" />
		{/key}
	</div>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.view {
		height: calc(var(--parasol-space-12) * 14);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		overflow: hidden;
	}
</style>
