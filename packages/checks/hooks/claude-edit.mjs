#!/usr/bin/env node
/**
 * A Claude Code hook: after an Edit or Write, check the edited file and tell the agent what the
 * edit added (findings the file didn't have at HEAD). Silent when there is nothing new, when the
 * file isn't one the lints read, or when anything goes wrong: a hook must never get in the way.
 *
 * In the repo being worked on, .claude/settings.json:
 *
 *   { "hooks": { "PostToolUse": [{ "matcher": "Edit|Write|MultiEdit",
 *       "hooks": [{ "type": "command", "command": "node /path/to/Parasol UI/packages/checks/hooks/claude-edit.mjs" }] }] } }
 *
 * Exit 2 with the findings on stderr is how a hook hands text back to the agent.
 */
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { CONFIG_FILE, check, lintById } from '../src/run.mjs'

let input = ''
process.stdin.on('data', (chunk) => (input += chunk))
process.stdin.on('end', () => {
	try {
		const file = JSON.parse(input)?.tool_input?.file_path
		if (!file) return
		// The repo: the nearest folder up with settings for the check, else with .git.
		let root = null
		for (const marker of [CONFIG_FILE, '.git']) {
			for (let dir = dirname(resolve(file)); !root && dir !== dirname(dir); dir = dirname(dir)) if (existsSync(join(dir, marker))) root = dir
			if (root) break
		}
		if (!root) return
		const r = check(root, { files: [resolve(file)], changed: 'HEAD', contrast: false })
		if (!r.errors.length) return
		const lints = [...new Set(r.errors.map((f) => f.lint))]
		console.error(
			[
				`parasol-check: this edit added ${r.errors.length === 1 ? 'a design-rule finding' : `${r.errors.length} design-rule findings`}.`,
				...r.errors.map((f) => `  ${f.file}:${f.line}  ${f.lint} (rule ${f.rule})  ${f.what}`),
				...lints.map((id) => `  ${id}: ${(r.kit && lintById.get(id).kitFix) || lintById.get(id).fix}`),
				'  The rule in full: parasol-check explain <lint>',
			].join('\n'),
		)
		process.exitCode = 2
	} catch {
		// Not a git repo, a file outside it, bad input: say nothing.
	}
})
