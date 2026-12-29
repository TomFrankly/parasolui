# Tasks demo

A task manager on the kit's data views: smart lists, projects, repeating tasks and project
progress, with every task and project made up (`seed.ts`). It's kept in this browser, and
Reset data in Settings puts back the samples.

- **Sidebar:** Search, then Inbox (tasks with no project, list or date), Today (due today or before, or ticked
  My Day), Upcoming (due after today), then Projects: All projects and each active project.
  The Projects heading folds its rows away, and its + adds a project, named in its
  row. A project's menu (right-click, or ⋯) renames it and changes its icon.
- **A project:** its icon (a click changes it), title and count, then its tasks in one of five views, picked at the top of its settings: To do (a list with sub-tasks nested), Cards (three lines at most: title, notes, then date and labels; a task with less takes a shorter row), Board (by Status), Calendar (by Due) and All tasks (a table). The lists
  are centered columns, as the smart lists are, and a task opens in a center peek.
- **Counts** leave out sub-tasks, which are part of their parent; Cards and Board show a project's top-level tasks.
- **Checking a task Done** says so in a toast with Undo, and Due is red once its day has passed (the property's Highlight overdue).
- **All projects:** a table of the projects with Progress and Summary worked out from their tasks.
  Opening a project goes to its tasks.
- **Repeating tasks:** a task with Repeat every and Repeat unit moves on to its next due date and
  goes back to To Do when it's checked Done (`watchDone`, `nextDue` in `store.svelte.ts`).

## Stand-ins for kit features to come

Three parts of this demo are its own code standing in for features the kit doesn't have yet. Each
is marked in `store.svelte.ts` and goes away when the feature lands:

| Here | Becomes |
|---|---|
| Assignee and Owner are choices of names | The person property, with avatars and a Me filter |
| Repeat every and Repeat unit, moved on by `watchDone` | A repeat rule on Due, with its picker and the next-date step |
| `ProjectSource` works out Tasks, Progress and Summary | Rollups over the Project relation, added from the + column menu |

To work on it alone: `npm run dev -w site`, then open `/demos.html?demo=tasks`.
