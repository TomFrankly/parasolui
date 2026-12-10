# Contributing

Thanks for helping. Parasol UI is early and its APIs still move, so for anything bigger than a
fix, open an issue first and say what you want to change. How changes get made and reviewed is
in [the agent loop](https://github.com/TomFrankly/skills/blob/main/plugins/agent-loop/skills/agent-loop/SKILL.md);
the repo's own rules are in [AGENTS.md](AGENTS.md).

## Setup

```bash
npm ci
npm run dev
```

## Before a pull request

```bash
npm test
npm run check
npm run check:design
```

All three must pass. A change to a component needs its catalog example to still show it working.
A bug fix needs a test that fails without it.

## Rules

The repo's rules, including dependencies and style, are in [AGENTS.md](AGENTS.md), each with the
tool that checks it.
