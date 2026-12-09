// @vitest-environment node
// The Bash hook that keeps agents off `git stash`: which commands it blocks, which it lets through.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { runsGitStash } from './hooks/no-git-stash.mjs'

const hookPath = fileURLToPath(new URL('./hooks/no-git-stash.mjs', import.meta.url))
const runHook = (command: string) => spawnSync(process.execPath, [hookPath], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' })

describe('runsGitStash', () => {
	it.each([
		'git stash',
		'git stash pop',
		'git stash push -m "wip"',
		'git stash list',
		'git stash apply stash@{0}',
		'git -C ../other stash',
		'git -C "/path with spaces" stash drop',
		'git -c core.pager=cat --no-pager stash show',
		'git --git-dir=.git --work-tree . stash',
		'/usr/bin/git stash',
		'npm test && git stash && npm test; git stash pop',
		'git status; git stash',
		'git status | git stash',
		'(cd packages && git stash)',
		'echo "$(git stash list)"',
		'echo `git stash list`',
		'FOO=1 git stash',
		'env GIT_DIR=.git git stash',
		'sudo -u someone git stash',
		'bash -c "git stash pop"',
		"sh -c 'cd x && git stash'",
		'git status\ngit stash',
		'git \\\n  stash',
	])('blocks %j', (command) => {
		expect(runsGitStash(command)).toBe(true)
	})

	it.each([
		'git status',
		'git commit -m "Hook: block git stash in Bash commands"',
		"git commit -m 'never stash; use a worktree'",
		'git log --grep stash',
		'git diff > /tmp/change.patch && git apply -R /tmp/change.patch',
		'git worktree add ../scratch origin/main',
		'git checkout stash-notes',
		'git -C stash status',
		'grep -rn "git stash" docs',
		'echo git stash',
		'rg stash',
		'npm run stash',
		"gh pr create --body 'Agents never run git stash'",
		'cat > notes.md <<EOF\ngit stash pop\nEOF\ngit status',
		"cat <<'END'\n\tgit stash\nEND",
		'# git stash\ngit status',
	])('allows %j', (command) => {
		expect(runsGitStash(command)).toBe(false)
	})
})

describe('the hook', () => {
	it('blocks with exit 2 and names the alternatives', () => {
		const run = runHook('git -C . stash pop')
		expect(run.status).toBe(2)
		expect(run.stderr).toContain('git worktree add ../scratch <base>')
		expect(run.stderr).toContain('git apply -R')
	})

	it('lets other commands through silently', () => {
		const run = runHook('git commit -m "no stash here"')
		expect(run.status).toBe(0)
		expect(run.stderr).toBe('')
		expect(run.stdout).toBe('')
	})

	it('stays silent on input it cannot read', () => {
		const run = spawnSync(process.execPath, [hookPath], { input: 'not json', encoding: 'utf8' })
		expect(run.status).toBe(0)
		expect(run.stderr).toBe('')
	})
})
