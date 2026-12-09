#!/usr/bin/env node
/**
 * A Claude Code hook: before a Bash command runs, block it if it runs `git stash` (any
 * subcommand, also as `git -C <dir> stash`, through `sh -c`, or after `&&`, `;` or `|`). The
 * stash list is shared by every worktree of a repo, so with several agents at work one agent's
 * `stash pop` can apply another's changes. Silent for every other command, and when anything goes
 * wrong: a hook must never get in the way of a command it can't read.
 *
 * In the repo being worked on, .claude/settings.json:
 *
 *   { "hooks": { "PreToolUse": [{ "matcher": "Bash",
 *       "hooks": [{ "type": "command", "command": "node /path/to/Parasol UI/packages/checks/hooks/no-git-stash.mjs" }] }] } }
 *
 * Exit 2 with the reason on stderr blocks the command and hands the reason to the agent.
 */
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const STASH_BLOCKED = [
	'Blocked: `git stash` is not used in this repo. The stash list is shared by every worktree, so',
	"parallel agents pop each other's stashes. Instead:",
	'  - to compare before and after, check the base out in a throwaway worktree:',
	'      git worktree add ../scratch <base>   (and `git worktree remove ../scratch` after)',
	'  - to set your changes aside and bring them back:',
	'      git diff > /tmp/change.patch && git apply -R /tmp/change.patch   (then `git apply /tmp/change.patch`)',
].join('\n')

/** Git's options that come before the subcommand and take the next word as their value. */
const GIT_OPTIONS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env', '--super-prefix', '--list-cmds'])

/** Words that run the command after them: `sudo git stash`, `env FOO=1 git stash`. */
const PREFIX_COMMANDS = new Set(['sudo', 'env', 'command', 'exec', 'nohup', 'time', 'nice', 'xargs'])

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash'])

const baseName = (word) => word.slice(word.lastIndexOf('/') + 1)

/**
 * Splits a shell command line into simple commands, each a list of words with quotes removed.
 * `$(…)` and backticks start a new command, so `echo $(git stash list)` is seen too.
 */
export function simpleCommands(line) {
	const commands = []
	let words = []
	let word = ''
	let inWord = false
	const heredocs = []
	const endWord = () => {
		if (inWord) words.push(word)
		word = ''
		inWord = false
	}
	const endCommand = () => {
		endWord()
		if (words.length) commands.push(words)
		words = []
	}
	for (let at = 0; at < line.length; at++) {
		const char = line[at]
		if (char === "'") {
			const close = line.indexOf("'", at + 1)
			const end = close === -1 ? line.length : close
			word += line.slice(at + 1, end)
			inWord = true
			at = end
		} else if (char === '"') {
			inWord = true
			for (at++; at < line.length && line[at] !== '"'; at++) {
				if (line[at] === '\\' && at + 1 < line.length) word += line[++at]
				else if (line[at] === '$' && line[at + 1] === '(') {
					const close = line.indexOf(')', at)
					const end = close === -1 ? line.length : close
					commands.push(...simpleCommands(line.slice(at + 2, end)))
					word += line.slice(at, end + 1)
					at = end
				} else word += line[at]
			}
		} else if (char === '\\' && at + 1 < line.length) {
			if (line[at + 1] !== '\n') word += line[at + 1]
			inWord = inWord || line[at + 1] !== '\n'
			at++
		} else if (char === '#' && !inWord) {
			const newline = line.indexOf('\n', at)
			at = newline === -1 ? line.length : newline - 1
		} else if (char === '<' && line.startsWith('<<', at) && !line.startsWith('<<<', at)) {
			const heredoc = /^<<(-?)\s*(['"]?)([^\s'";&|<>()]+)\2/.exec(line.slice(at))
			if (heredoc) {
				heredocs.push(heredoc[3])
				at += heredoc[0].length - 1
			} else at++
		} else if (/\s/.test(char)) {
			if (char === '\n') {
				endCommand()
				// A here-document's lines are text for a command, not commands.
				for (const delimiter of heredocs.splice(0)) {
					let lineEnd = line.indexOf('\n', at + 1)
					while (lineEnd !== -1 && line.slice(at + 1, lineEnd).replace(/^\t+/, '') !== delimiter) {
						at = lineEnd
						lineEnd = line.indexOf('\n', at + 1)
					}
					at = lineEnd === -1 ? line.length : lineEnd
				}
			} else endWord()
		} else if (';&|()`'.includes(char) || (char === '$' && line[at + 1] === '(')) {
			endCommand()
			if (char === '$') at++
		} else if ((char === '{' || char === '}') && !inWord) {
			endCommand()
		} else {
			word += char
			inWord = true
		}
	}
	endCommand()
	return commands
}

/** The git subcommand a simple command runs, or null when it doesn't run git. */
function gitSubcommand(words) {
	let at = 0
	while (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[at] ?? '')) at++
	// After `sudo`, `xargs` and the like, their own options come first: take the first `git`.
	if (PREFIX_COMMANDS.has(baseName(words[at] ?? ''))) at = words.findIndex((word, index) => index > at && baseName(word) === 'git')
	if (at === -1 || baseName(words[at] ?? '') !== 'git') return null
	for (at++; at < words.length; at++) {
		const word = words[at]
		if (GIT_OPTIONS_WITH_VALUE.has(word)) at++
		else if (!word.startsWith('-')) return word
	}
	return null
}

/** True when the command line runs `git stash` anywhere in it. */
export function runsGitStash(line) {
	for (const words of simpleCommands(line)) {
		if (gitSubcommand(words) === 'stash') return true
		const shell = words.findIndex((word) => SHELLS.has(baseName(word)))
		const script = shell === -1 ? -1 : words.indexOf('-c', shell)
		if (script !== -1 && words[script + 1] && runsGitStash(words[script + 1])) return true
	}
	return false
}

const isMain = (() => {
	try {
		return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
	} catch {
		return false
	}
})()

if (isMain) {
	let input = ''
	process.stdin.on('data', (chunk) => (input += chunk))
	process.stdin.on('end', () => {
		let command
		try {
			command = JSON.parse(input)?.tool_input?.command
		} catch {
			return
		}
		if (typeof command === 'string' && runsGitStash(command)) {
			console.error(STASH_BLOCKED)
			process.exitCode = 2
		}
	})
}
