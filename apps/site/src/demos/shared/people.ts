/**
 * Everyone who appears in the demos, and their pictures: the file in `avatars/` named for the
 * person's `id` (avatars/README.md says how they're made and credits the artist). Every name but Thomas Frank's is invented.
 */
export const PEOPLE = [
	// The person using every demo.
	{ id: 'thomas-frank', name: 'Thomas Frank' },
	// The help desk's other agents.
	{ id: 'sam-whitfield', name: 'Sam Whitfield' },
	{ id: 'priya-nair', name: 'Priya Nair' },
	{ id: 'leo-brandt', name: 'Leo Brandt' },
	// Its customers.
	{ id: 'dana-kim', name: 'Dana Kim' },
	{ id: 'marcus-reid', name: 'Marcus Reid' },
	{ id: 'elena-petrova', name: 'Elena Petrova' },
	{ id: 'tom-haskins', name: 'Tom Haskins' },
	{ id: 'aisha-bello', name: 'Aisha Bello' },
	{ id: 'jordan-lee', name: 'Jordan Lee' },
	{ id: 'grace-liu', name: 'Grace Liu' },
	{ id: 'omar-haddad', name: 'Omar Haddad' },
	{ id: 'nina-kowalski', name: 'Nina Kowalski' },
	{ id: 'ben-carter', name: 'Ben Carter' },
	{ id: 'sofia-alvarez', name: 'Sofia Alvarez' },
	{ id: 'henry-walsh', name: 'Henry Walsh' },
	{ id: 'chloe-martin', name: 'Chloe Martin' },
	{ id: 'victor-huang', name: 'Victor Huang' },
	{ id: 'lauren-price', name: 'Lauren Price' },
	// The rest of the Tasks demo's team.
	{ id: 'jordan-patel', name: 'Jordan Patel' },
	{ id: 'sam-okafor', name: 'Sam Okafor' },
	{ id: 'riley-chen', name: 'Riley Chen' },
]

const files = import.meta.glob<string>('./avatars/*.{webp,avif,png,jpg}', { eager: true, query: '?url', import: 'default' })
const pictures = new Map(Object.entries(files).map(([path, url]) => [path.slice('./avatars/'.length).replace(/\.\w+$/, ''), url]))

const byName = new Map(PEOPLE.map((p) => [p.name, pictures.get(p.id)]))
/** A person's picture, by their name. */
export const avatarOf = (name: string): string | undefined => byName.get(name)
