import { expect, test } from 'vitest'
import { AGENTS, CUSTOMERS } from '../helpdesk/conversations'
import { PEOPLE as TEAM } from '../tasks/seed'
import { avatarOf } from './people'
import { BRAMBLEWOOD, PERSONAL } from './workspace'

test('everyone in the demos has a picture', () => {
	const names = [...AGENTS.map((a) => a.name), ...CUSTOMERS.map(([name]) => name), ...TEAM.map((p) => p.name), BRAMBLEWOOD.person, PERSONAL.person]
	expect(names.filter((name) => !avatarOf(name))).toEqual([])
})
