/** The Desktop shell section's sample data: a small team's projects and their tasks. */
import type { Hue } from '@parasolui/tokens/hues'

export type Status = 'To do' | 'In progress' | 'Done'

export type Task = {
	id: string
	title: string
	project: string
	status: Status
	owner: string
	due: string
	note: string
	mine?: boolean
	unread?: boolean
}

export type Project = { id: string; name: string; hue: Hue }

export const PROJECTS: Project[] = [
	{ id: 'web', name: 'Website refresh', hue: 'blue' },
	{ id: 'app', name: 'Mobile app', hue: 'green' },
	{ id: 'brand', name: 'Brand guide', hue: 'pink' },
	{ id: 'launch', name: 'Spring launch', hue: 'orange' },
]

export const TASKS: Task[] = [
	{ id: 't1', title: 'New home page layout', project: 'web', status: 'In progress', owner: 'Maya Chen', due: 'Mar 4', note: 'Two columns on wide screens, one on phones. Keep the sign-up button above the fold.', mine: true, unread: true },
	{ id: 't2', title: 'Pricing table copy', project: 'web', status: 'To do', owner: 'Sam Ortiz', due: 'Mar 6', note: 'Shorter plan names, and say what each plan adds over the one before it.', unread: true },
	{ id: 't3', title: 'Move the blog to the new theme', project: 'web', status: 'To do', owner: 'Maya Chen', due: 'Mar 12', note: 'Check the old posts with wide images before switching over.', mine: true },
	{ id: 't4', title: 'Fix the footer links', project: 'web', status: 'Done', owner: 'Lee Park', due: 'Feb 26', note: 'Three links pointed at pages that no longer exist.' },
	{ id: 't5', title: 'Sign-in screen', project: 'app', status: 'In progress', owner: 'Lee Park', due: 'Mar 5', note: 'Email first, then a code. No passwords in the first version.', unread: true },
	{ id: 't6', title: 'Offline mode for notes', project: 'app', status: 'To do', owner: 'Maya Chen', due: 'Mar 18', note: 'Keep the last 50 notes on the phone and sync when back online.', mine: true },
	{ id: 't7', title: 'Push notification settings', project: 'app', status: 'To do', owner: 'Sam Ortiz', due: 'Mar 20', note: 'One switch per kind of message, all on by default.' },
	{ id: 't8', title: 'App store screenshots', project: 'app', status: 'Done', owner: 'Ana Ruiz', due: 'Feb 28', note: 'Five screens, light and dark.' },
	{ id: 't9', title: 'Logo spacing rules', project: 'brand', status: 'In progress', owner: 'Ana Ruiz', due: 'Mar 7', note: 'Clear space equal to the height of the letter A on every side.', mine: true },
	{ id: 't10', title: 'Color palette page', project: 'brand', status: 'To do', owner: 'Ana Ruiz', due: 'Mar 11', note: 'Primary, accent and three grays, with the contrast of each pair.' },
	{ id: 't11', title: 'Photo style examples', project: 'brand', status: 'To do', owner: 'Sam Ortiz', due: 'Mar 14', note: 'Natural light, people at work, no stock poses.' },
	{ id: 't12', title: 'Launch checklist', project: 'launch', status: 'In progress', owner: 'Sam Ortiz', due: 'Mar 9', note: 'Who signs off on what, and the order things go live in.', unread: true },
	{ id: 't13', title: 'Press kit', project: 'launch', status: 'To do', owner: 'Lee Park', due: 'Mar 15', note: 'Logos, screenshots, a short story of the product and two quotes.' },
	{ id: 't14', title: 'Email to early users', project: 'launch', status: 'To do', owner: 'Maya Chen', due: 'Mar 21', note: 'Thank them first, then what is new. Under 150 words.', mine: true },
]

/** What the sidebar can show: a project, or one of the two lists across every project. */
export type ViewId = 'inbox' | 'mine' | Project['id']

export function tasksIn(view: ViewId): Task[] {
	if (view === 'inbox') return TASKS.filter((t) => t.unread)
	if (view === 'mine') return TASKS.filter((t) => t.mine)
	return TASKS.filter((t) => t.project === view)
}

/**
 * How many tasks a view lists: the sidebar's count beside the view and the list header's count
 * both read this, so the two can't disagree.
 */
export const countOf = (view: ViewId): number => tasksIn(view).length

export function nameOf(view: ViewId): string {
	if (view === 'inbox') return 'Inbox'
	if (view === 'mine') return 'My tasks'
	return PROJECTS.find((p) => p.id === view)?.name ?? ''
}

export const projectOf = (t: Task) => PROJECTS.find((p) => p.id === t.project)
