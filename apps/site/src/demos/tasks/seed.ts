/**
 * The Tasks demo's made-up data: the people on a small team, their projects and their tasks. Due
 * dates are days from the day the page loads (`due: 0` is today, `-2` two days ago), so Today and
 * Upcoming always have something in them. Every name here is invented.
 */

export type Person = { id: string; name: string }
export const PEOPLE: Person[] = [
	{ id: 'alex', name: 'Alex Rivera' },
	{ id: 'jordan', name: 'Jordan Patel' },
	{ id: 'sam', name: 'Sam Okafor' },
	{ id: 'riley', name: 'Riley Chen' },
]
/** The person using the demo: new tasks, Assign to me and the Assigned to me list. */
export const ME = 'alex'

export type SeedProject = { id: string; name: string; status: 'planned' | 'on-hold' | 'doing' | 'ongoing' | 'done'; hue: string; deadline?: number; owner: string }
export const PROJECTS: SeedProject[] = [
	{ id: 'newsletter', name: 'Launch the newsletter', status: 'doing', hue: 'blue', deadline: 24, owner: 'alex' },
	{ id: 'kitchen', name: 'Kitchen renovation', status: 'doing', hue: 'orange', deadline: 52, owner: 'alex' },
	{ id: 'spanish', name: 'Spanish B1 exam', status: 'doing', hue: 'green', deadline: 80, owner: 'alex' },
	{ id: 'home', name: 'Home and errands', status: 'ongoing', hue: 'slate', owner: 'alex' },
	{ id: 'lisbon', name: 'Plan the Lisbon trip', status: 'planned', hue: 'violet', deadline: 120, owner: 'riley' },
	{ id: 'move', name: 'Move to the new apartment', status: 'done', hue: 'teal', deadline: -40, owner: 'alex' },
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
}

export const TASKS: SeedTask[] = [
	// The Inbox: caught quickly, not sorted into a project, a list or a day yet.
	{ name: 'Look into a standing desk' },
	{ name: 'Reply to the dentist about rescheduling' },
	{ name: 'Idea: a reading list page on the site' },
	{ name: 'Find the warranty for the dishwasher' },

	// Launch the newsletter
	{ name: 'Pick a newsletter platform', project: 'newsletter', status: 'done', due: -9, priority: 'high', assignee: 'alex', doneAgo: 8 },
	{ name: 'Write the welcome email', project: 'newsletter', status: 'doing', due: 0, priority: 'high', assignee: 'alex', labels: ['Deep work'], myDay: true },
	{ name: 'Design the header image', project: 'newsletter', due: 2, priority: 'medium', assignee: 'riley', smartList: 'delegated' },
	{ name: 'Draft the first three issues', project: 'newsletter', due: 6, priority: 'high', assignee: 'alex', labels: ['Deep work'] },
	{ name: 'Outline issue 1', project: 'newsletter', parent: 'Draft the first three issues', due: 3, assignee: 'alex' },
	{ name: 'Outline issue 2', project: 'newsletter', parent: 'Draft the first three issues', due: 4, assignee: 'alex' },
	{ name: 'Outline issue 3', project: 'newsletter', parent: 'Draft the first three issues', due: 5, assignee: 'alex' },
	{ name: 'Set up the sign-up form on the site', project: 'newsletter', due: 8, priority: 'medium', assignee: 'jordan', labels: ['Computer'], smartList: 'delegated' },
	{ name: 'Ask five friends to test the sign-up', project: 'newsletter', due: 10, priority: 'low', assignee: 'alex', labels: ['Quick'] },
	{ name: 'Send the weekly issue', project: 'newsletter', due: 4, priority: 'high', assignee: 'alex', repeat: [1, 'week'], labels: ['Computer'] },

	// Kitchen renovation
	{ name: 'Measure the kitchen', project: 'kitchen', status: 'done', due: -14, assignee: 'alex', doneAgo: 14 },
	{ name: 'Get three contractor quotes', project: 'kitchen', status: 'doing', due: -1, priority: 'high', assignee: 'alex', labels: ['Phone'], myDay: true },
	{ name: 'Choose countertop material', project: 'kitchen', due: 5, priority: 'medium', assignee: 'alex' },
	{ name: 'Order cabinet samples', project: 'kitchen', due: 1, priority: 'medium', assignee: 'sam', labels: ['Computer'], smartList: 'delegated' },
	{ name: 'Book the electrician', project: 'kitchen', due: 12, priority: 'medium', assignee: 'alex', labels: ['Phone'] },
	{ name: 'Pick paint colors', project: 'kitchen', smartList: 'someday', priority: 'low' },

	// Spanish B1 exam
	{ name: 'Daily vocabulary review', project: 'spanish', due: 0, priority: 'medium', assignee: 'alex', repeat: [1, 'day'], labels: ['Quick'] },
	{ name: 'Conversation class', project: 'spanish', due: 2, priority: 'medium', assignee: 'alex', repeat: [1, 'week'] },
	{ name: 'Register for the exam', project: 'spanish', due: 9, priority: 'high', assignee: 'alex', labels: ['Computer'] },
	{ name: 'Practice test: reading', project: 'spanish', status: 'done', due: -3, assignee: 'alex', doneAgo: 3 },
	{ name: 'Practice test: listening', project: 'spanish', due: 3, priority: 'medium', assignee: 'alex', labels: ['Deep work'] },
	{ name: 'Watch a film in Spanish', project: 'spanish', smartList: 'someday', priority: 'low' },

	// Home and errands: an ongoing area, mostly repeating chores.
	{ name: 'Pay rent', project: 'home', due: 6, priority: 'high', assignee: 'alex', repeat: [1, 'month'], labels: ['Computer', 'Quick'] },
	{ name: 'Water the plants', project: 'home', due: -2, priority: 'low', assignee: 'alex', repeat: [3, 'day'], labels: ['Quick'] },
	{ name: 'Take out recycling', project: 'home', due: 1, priority: 'low', assignee: 'alex', repeat: [1, 'week'], labels: ['Errand'] },
	{ name: 'Review the budget', project: 'home', due: 18, priority: 'medium', assignee: 'alex', repeat: [1, 'month-last'], labels: ['Computer'] },
	{ name: 'Renew car registration', project: 'home', due: 45, priority: 'medium', assignee: 'alex', repeat: [1, 'year'], labels: ['Errand'] },
	{ name: 'Buy a birthday gift for Mom', project: 'home', due: 7, priority: 'high', assignee: 'alex', labels: ['Errand'] },
	{ name: 'Return the library books', project: 'home', due: 0, priority: 'medium', assignee: 'alex', labels: ['Errand', 'Quick'] },
	{ name: 'Fix the squeaky door', project: 'home', smartList: 'next', priority: 'low', assignee: 'alex', labels: ['Quick'] },
	{ name: 'Call the bank about the card', project: 'home', smartList: 'next', priority: 'medium', assignee: 'alex', labels: ['Phone'], myDay: true },

	// Plan the Lisbon trip: planned, not started.
	{ name: 'Pick travel dates', project: 'lisbon', due: 14, priority: 'medium', assignee: 'riley' },
	{ name: 'Book flights', project: 'lisbon', due: 21, priority: 'high', assignee: 'riley', labels: ['Computer'] },
	{ name: 'Find a place to stay', project: 'lisbon', smartList: 'someday', assignee: 'alex' },

	// Move to the new apartment: done.
	{ name: 'Pack the books', project: 'move', status: 'done', due: -45, assignee: 'alex', doneAgo: 44 },
	{ name: 'Forward the mail', project: 'move', status: 'done', due: -42, assignee: 'alex', doneAgo: 42 },
	{ name: 'Hire movers', project: 'move', status: 'done', due: -50, assignee: 'sam', doneAgo: 50 },
]
