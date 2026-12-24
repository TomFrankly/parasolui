/**
 * Everyone who appears in the demos, and their pictures. A picture is a file in `avatars/` named for
 * the person's `id`; without one they get their initials on a color (`standIn`). Every name is invented.
 */

/** The two ends of a stand-in's color. */
const COLORS = {
	coral: ['#f28b6d', '#d4553f'],
	amber: ['#e9a94b', '#c0761c'],
	green: ['#6cb27c', '#3b7f52'],
	teal: ['#4fb0ac', '#24787a'],
	blue: ['#6ea0e8', '#3a67c2'],
	violet: ['#9d8bea', '#6a52c4'],
	pink: ['#e486b0', '#b84a80'],
	brown: ['#b99478', '#81593f'],
} as const

type Person = { id: string; name: string; color: keyof typeof COLORS }
export const PEOPLE: Person[] = [
	// The help desk's agents.
	{ id: 'maya-ortiz', name: 'Maya Ortiz', color: 'coral' },
	{ id: 'sam-whitfield', name: 'Sam Whitfield', color: 'blue' },
	{ id: 'priya-nair', name: 'Priya Nair', color: 'violet' },
	{ id: 'leo-brandt', name: 'Leo Brandt', color: 'green' },
	// Its customers.
	{ id: 'dana-kim', name: 'Dana Kim', color: 'teal' },
	{ id: 'marcus-reid', name: 'Marcus Reid', color: 'amber' },
	{ id: 'elena-petrova', name: 'Elena Petrova', color: 'pink' },
	{ id: 'tom-haskins', name: 'Tom Haskins', color: 'brown' },
	{ id: 'aisha-bello', name: 'Aisha Bello', color: 'violet' },
	{ id: 'jordan-lee', name: 'Jordan Lee', color: 'blue' },
	{ id: 'grace-liu', name: 'Grace Liu', color: 'coral' },
	{ id: 'omar-haddad', name: 'Omar Haddad', color: 'green' },
	{ id: 'nina-kowalski', name: 'Nina Kowalski', color: 'pink' },
	{ id: 'ben-carter', name: 'Ben Carter', color: 'teal' },
	{ id: 'sofia-alvarez', name: 'Sofia Alvarez', color: 'amber' },
	{ id: 'henry-walsh', name: 'Henry Walsh', color: 'brown' },
	{ id: 'chloe-martin', name: 'Chloe Martin', color: 'violet' },
	{ id: 'victor-huang', name: 'Victor Huang', color: 'blue' },
	{ id: 'lauren-price', name: 'Lauren Price', color: 'coral' },
	// The Tasks demo's team.
	{ id: 'alex-rivera', name: 'Alex Rivera', color: 'teal' },
	{ id: 'jordan-patel', name: 'Jordan Patel', color: 'amber' },
	{ id: 'sam-okafor', name: 'Sam Okafor', color: 'green' },
	{ id: 'riley-chen', name: 'Riley Chen', color: 'pink' },
]

const files = import.meta.glob<string>('./avatars/*.{webp,avif,png,jpg}', { eager: true, query: '?url', import: 'default' })
const pictures = new Map(Object.entries(files).map(([path, url]) => [path.slice('./avatars/'.length).replace(/\.\w+$/, ''), url]))

const initials = (name: string) =>
	name
		.split(' ')
		.map((word) => word[0])
		.join('')

function standIn({ name, color }: Person): string {
	const [from, to] = COLORS[color]
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="160" height="160" fill="url(#g)"/><text x="80" y="82" fill="#fff" font-family="system-ui,-apple-system,sans-serif" font-size="62" font-weight="600" text-anchor="middle" dominant-baseline="central">${initials(name)}</text></svg>`
	return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const byName = new Map(PEOPLE.map((p) => [p.name, pictures.get(p.id) ?? standIn(p)]))
/** A person's picture, by their name. */
export const avatarOf = (name: string): string | undefined => byName.get(name)
