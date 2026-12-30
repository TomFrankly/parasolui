/**
 * The Tasks demo's made-up data: the people on a small team, their projects and their tasks. Due
 * dates are days from the day the page loads (`due: 0` is today, `-2` two days ago), so Today and
 * Upcoming always have something in them. Every name here is invented.
 */

export type Person = { id: string; name: string }
export const PEOPLE: Person[] = [
	{ id: 'thomas', name: 'Thomas Frank' },
	{ id: 'jordan', name: 'Jordan Patel' },
	{ id: 'sam', name: 'Sam Okafor' },
	{ id: 'riley', name: 'Riley Chen' },
]
/** The person using the demo: new tasks, Assign to me and the Assigned to me list. */
export const ME = 'thomas'

import type { Hue } from '@parasolui/tokens/hues'

export type SeedProject = { id: string; name: string; status: 'planned' | 'on-hold' | 'doing' | 'ongoing' | 'done'; icon: string; hue: Hue; deadline?: number; owner: string }
export const PROJECTS: SeedProject[] = [
	{ id: 'newsletter', name: 'Launch the newsletter', status: 'doing', icon: 'lucide:mail', hue: 'blue', deadline: 24, owner: 'thomas' },
	{ id: 'kitchen', name: 'Kitchen renovation', status: 'doing', icon: 'lucide:hammer', hue: 'orange', deadline: 52, owner: 'thomas' },
	{ id: 'spanish', name: 'Spanish B1 exam', status: 'doing', icon: 'lucide:languages', hue: 'green', deadline: 80, owner: 'thomas' },
	{ id: 'home', name: 'Home and errands', status: 'ongoing', icon: 'lucide:house', hue: 'slate', owner: 'thomas' },
	{ id: 'lisbon', name: 'Plan the Lisbon trip', status: 'planned', icon: 'lucide:plane', hue: 'violet', deadline: 120, owner: 'riley' },
	{ id: 'move', name: 'Move to the new apartment', status: 'done', icon: 'lucide:truck', hue: 'teal', deadline: -40, owner: 'thomas' },
]

export type Unit = 'day' | 'week' | 'month' | 'month-last' | 'year'
export type SeedTask = {
	name: string
	project?: string
	status?: 'todo' | 'doing' | 'done'
	due?: number
	priority?: 'high' | 'medium' | 'low'
	assignee?: string
	labels?: string[]
	myDay?: boolean
	smartList?: 'next' | 'delegated' | 'someday'
	/** Every N units, counted from the due date. */
	repeat?: [number, Unit]
	/** The task this is a sub-task of, by its name. */
	parent?: string
	/** Days ago it was done, for a done task. */
	doneAgo?: number
	/** A few sentences about it: the Cards view's preview. */
	notes?: string
}

export const TASKS: SeedTask[] = [
	// The Inbox: caught quickly, not sorted into a project, a list or a day yet.
	{ name: 'Look into a standing desk', notes: 'One that goes low enough for typing, with a memory button.' },
	{ name: 'Reply to the dentist about rescheduling' },
	{ name: 'Idea: a reading list page on the site' },
	{ name: 'Find the warranty for the dishwasher' },

	// Launch the newsletter
	{ name: 'Pick a newsletter platform', project: 'newsletter', status: 'done', due: -9, priority: 'high', assignee: 'thomas', doneAgo: 8 },
	{ name: 'Write the welcome email', project: 'newsletter', status: 'doing', due: 0, priority: 'high', assignee: 'thomas', labels: ['Deep work'], myDay: true, notes: 'Say who it\'s for and what a reader gets each week. Keep it under 200 words, link the three best posts, and end with a question people can reply to.' },
	{ name: 'Design the header image', project: 'newsletter', due: 2, priority: 'medium', assignee: 'riley', smartList: 'delegated', notes: 'Riley has the brand colors. Wide and calm, readable on a phone, no text that repeats the subject line.' },
	{ name: 'Draft the first three issues', project: 'newsletter', due: 6, priority: 'high', assignee: 'thomas', labels: ['Deep work'], notes: 'One per week for the first month. Each needs a short story, one idea to try, and two links worth a click.' },
	{ name: 'Outline issue 1', project: 'newsletter', parent: 'Draft the first three issues', due: 3, assignee: 'thomas', notes: 'Why I started writing, and the one habit that stuck this year.' },
	{ name: 'Outline issue 2', project: 'newsletter', parent: 'Draft the first three issues', due: 4, assignee: 'thomas', notes: 'The tools I use every day, with one honest downside each.' },
	{ name: 'Outline issue 3', project: 'newsletter', parent: 'Draft the first three issues', due: 5, assignee: 'thomas', notes: 'Answer the best reader questions from the first two issues.' },
	{ name: 'Set up the sign-up form on the site', project: 'newsletter', due: 8, priority: 'medium', assignee: 'jordan', labels: ['Computer'], smartList: 'delegated', notes: 'Jordan is adding it to the footer and the About page. One field, the email, and a note on how often it sends.' },
	{ name: 'Ask five friends to test the sign-up', project: 'newsletter', due: 10, priority: 'low', assignee: 'thomas', labels: ['Quick'], notes: 'Ask them to sign up on a phone and on a laptop, and to tell me if the welcome email lands in spam.' },
	{ name: 'Send the weekly issue', project: 'newsletter', due: 4, priority: 'high', assignee: 'thomas', repeat: [1, 'week'], labels: ['Computer'], notes: 'Tuesday morning. Proofread on a phone first, then schedule it for 8 am.' },

	// Kitchen renovation
	{ name: 'Measure the kitchen', project: 'kitchen', status: 'done', due: -14, assignee: 'thomas', doneAgo: 14 },
	{ name: 'Get three contractor quotes', project: 'kitchen', status: 'doing', due: -1, priority: 'high', assignee: 'thomas', labels: ['Phone'], myDay: true, notes: 'Called Marco and BuildRight; waiting on the third. Ask each about lead time and whether the quote includes the electrical work.' },
	{ name: 'Choose countertop material', project: 'kitchen', due: 5, priority: 'medium', assignee: 'thomas', notes: 'Quartz or butcher block. Quartz costs more but needs no oiling; bring the cabinet samples to the showroom.' },
	{ name: 'Order cabinet samples', project: 'kitchen', due: 1, priority: 'medium', assignee: 'sam', labels: ['Computer'], smartList: 'delegated', notes: 'Sam is ordering the sage green and the white oak doors.' },
	{ name: 'Book the electrician', project: 'kitchen', due: 12, priority: 'medium', assignee: 'thomas', labels: ['Phone'], notes: 'Two new outlets by the counter and lights under the cabinets. After the cabinets go in, before the countertop.' },
	{ name: 'Pick paint colors', project: 'kitchen', smartList: 'someday', priority: 'low', notes: 'Something warm that works with white oak.' },

	// Spanish B1 exam
	{ name: 'Daily vocabulary review', project: 'spanish', due: 0, priority: 'medium', assignee: 'thomas', repeat: [1, 'day'], labels: ['Quick'], notes: 'Twenty cards a day in the app, then five new words written in a sentence.' },
	{ name: 'Conversation class', project: 'spanish', due: 2, priority: 'medium', assignee: 'thomas', repeat: [1, 'week'], notes: 'Thursday at 6 with Lucía. Prepare two things to talk about.' },
	{ name: 'Register for the exam', project: 'spanish', due: 9, priority: 'high', assignee: 'thomas', labels: ['Computer'], notes: 'The spring session fills up fast. Need a passport number and the fee, about 120 euros.' },
	{ name: 'Practice test: reading', project: 'spanish', status: 'done', due: -3, assignee: 'thomas', doneAgo: 3, notes: 'Scored 78%. Slow on the long article; practice skimming for the main idea first.' },
	{ name: 'Practice test: listening', project: 'spanish', due: 3, priority: 'medium', assignee: 'thomas', labels: ['Deep work'], notes: 'Use the 2024 paper, played once at full speed with no pauses, as on the day.' },
	{ name: 'Watch a film in Spanish', project: 'spanish', smartList: 'someday', priority: 'low' },

	// Home and errands: an ongoing area, mostly repeating chores.
	{ name: 'Pay rent', project: 'home', due: 6, priority: 'high', assignee: 'thomas', repeat: [1, 'month'], labels: ['Computer', 'Quick'] },
	{ name: 'Water the plants', project: 'home', due: -2, priority: 'low', assignee: 'thomas', repeat: [3, 'day'], labels: ['Quick'] },
	{ name: 'Take out recycling', project: 'home', due: 1, priority: 'low', assignee: 'thomas', repeat: [1, 'week'], labels: ['Errand'] },
	{ name: 'Review the budget', project: 'home', due: 18, priority: 'medium', assignee: 'thomas', repeat: [1, 'month-last'], labels: ['Computer'] },
	{ name: 'Renew car registration', project: 'home', due: 45, priority: 'medium', assignee: 'thomas', repeat: [1, 'year'], labels: ['Errand'] },
	{ name: 'Buy a birthday gift for Mom', project: 'home', due: 7, priority: 'high', assignee: 'thomas', labels: ['Errand'], notes: 'She mentioned a good bread knife and the new book from her favorite author. Order by Friday so it arrives in time.' },
	{ name: 'Return the library books', project: 'home', due: 0, priority: 'medium', assignee: 'thomas', labels: ['Errand', 'Quick'] },
	{ name: 'Fix the squeaky door', project: 'home', smartList: 'next', priority: 'low', assignee: 'thomas', labels: ['Quick'], notes: 'The bedroom door. A drop of oil on the hinges, or take the pins out and clean them.' },
	{ name: 'Call the bank about the card', project: 'home', smartList: 'next', priority: 'medium', assignee: 'thomas', labels: ['Phone'], myDay: true, notes: 'The new card hasn\'t come. Ask whether to cancel the old one and when the new one ships.' },

	// Plan the Lisbon trip: planned, not started.
	{ name: 'Pick travel dates', project: 'lisbon', due: 14, priority: 'medium', assignee: 'riley', notes: 'Riley prefers early June. Check the long weekend and the price of flights either side.' },
	{ name: 'Book flights', project: 'lisbon', due: 21, priority: 'high', assignee: 'riley', labels: ['Computer'], notes: 'Direct if it\'s under 50 more. A window seat, one bag each.' },
	{ name: 'Find a place to stay', project: 'lisbon', smartList: 'someday', assignee: 'thomas', notes: 'Somewhere in Alfama or Príncipe Real, with a kitchen and walkable to the tram.' },

	// Move to the new apartment: done.
	{ name: 'Pack the books', project: 'move', status: 'done', due: -45, assignee: 'thomas', doneAgo: 44 },
	{ name: 'Forward the mail', project: 'move', status: 'done', due: -42, assignee: 'thomas', doneAgo: 42 },
	{ name: 'Hire movers', project: 'move', status: 'done', due: -50, assignee: 'sam', doneAgo: 50 },
]
