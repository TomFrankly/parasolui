/**
 * The Help desk demo's made-up support inbox: Bramblewood, a fictional maker of a project planner,
 * its four agents, its customers and their conversations. Times are minutes before the page loaded,
 * so the inbox always reads as current. Every name and address but Thomas Frank's name is invented.
 */

export type Agent = { id: string; name: string }
export const AGENTS: Agent[] = [
	{ id: 'thomas', name: 'Thomas Frank' },
	{ id: 'sam', name: 'Sam Whitfield' },
	{ id: 'priya', name: 'Priya Nair' },
	{ id: 'leo', name: 'Leo Brandt' },
]
/** The agent using the demo: Assign to me, and the author of replies and notes. */
export const ME = 'thomas'

/** Name, email, plan. */
export const CUSTOMERS: [string, string, string][] = [
	['Dana Kim', 'dana.kim@example.com', 'Team'],
	['Marcus Reid', 'marcus@example.com', 'Pro'],
	['Elena Petrova', 'elena.petrova@example.com', 'Team'],
	['Tom Haskins', 'tom.haskins@example.com', 'Free'],
	['Aisha Bello', 'aisha@example.com', 'Pro'],
	['Jordan Lee', 'jordan.lee@example.com', 'Team'],
	['Grace Liu', 'grace.liu@example.com', 'Free'],
	['Omar Haddad', 'omar.haddad@example.com', 'Pro'],
	['Nina Kowalski', 'nina.k@example.com', 'Business'],
	['Ben Carter', 'ben.carter@example.com', 'Team'],
	['Sofia Alvarez', 'sofia.alvarez@example.com', 'Pro'],
	['Henry Walsh', 'henry.walsh@example.com', 'Business'],
	['Chloe Martin', 'chloe.martin@example.com', 'Free'],
	['Victor Huang', 'victor.huang@example.com', 'Business'],
	['Lauren Price', 'lauren.price@example.com', 'Team'],
]

/** Who wrote a message: `c` the customer, an agent's id, or `!` and an agent's id for an internal note. */
type Raw = [subject: string, customer: number, status: string, priority: string, assignee: string, tags: string, snoozeHours: number, messages: [who: string, minutesAgo: number, text: string][]]

const H = 60
const D = 24 * H

export const RAW: Raw[] = [
	['Can’t sign in after a password reset', 0, 'open', 'high', '', 'Account', 0, [
		['c', 12, 'I reset my password this morning, but the sign-in page still says the password is wrong. I tried in two different browsers. Could you take a look?'],
	]],
	['Charged twice for March', 1, 'open', 'urgent', 'thomas', 'Billing', 0, [
		['c', 95, 'My card was charged $48 twice on March 3. We only have one workspace. Please refund the extra charge.'],
		['!thomas', 80, 'The payment log shows two invoices: the second came from a retry after a timeout. Refund the second one and reply once it goes through.'],
	]],
	['Calendar sync stopped working', 2, 'open', 'normal', 'sam', 'Sync, Bug', 0, [
		['c', 3 * H, 'Since yesterday, tasks with due dates don’t show up in my calendar anymore. Nothing changed on my side.'],
		['sam', 2 * H, 'Thanks, Elena. Could you open Settings › Integrations and tell me what the Calendar row says under Status?'],
		['c', 40, 'It says “Connected”, last synced 2 days ago.'],
	]],
	['How do I export a project to CSV?', 3, 'waiting', 'low', 'priya', 'How-to', 0, [
		['c', 26 * H, 'I need to send our project plan to a client who doesn’t use Bramblewood. Is there a way to export it as a spreadsheet?'],
		['priya', 22 * H, 'Yes! Open the project, click ⋯ at the top right and choose Export › CSV. Every task comes out as a row, with its dates, assignee and status. Let me know if that works for you.'],
	]],
	['Dark mode for the mobile app', 4, 'closed', 'low', 'leo', 'Feature request, Mobile', 0, [
		['c', 6 * D, 'Any plans for a dark mode in the phone app? The desktop app has one and I miss it in the evening.'],
		['leo', 6 * D - 3 * H, 'Thanks for asking, Aisha. It’s on our list for the next mobile release. I’ve added your vote to the request.'],
		['c', 6 * D - 5 * H, 'Great, thank you!'],
	]],
	['Invite link expired for a new teammate', 5, 'open', 'high', '', 'Account', 0, [
		['c', 25, 'I invited a new designer on Friday, and today the link says it has expired. Can you send a new one, or tell me how to?'],
	]],
	['Upgrading to the Team plan', 6, 'waiting', 'normal', 'thomas', 'Billing', 0, [
		['c', 2 * D, 'We’re growing to six people. If we upgrade to Team now, do we pay the full month or only the rest of it?'],
		['thomas', 2 * D - 4 * H, 'Only the rest of it. We credit the unused part of your current plan, so the first Team invoice is smaller. Want me to switch it for you?'],
	]],
	['Attachments won’t upload on a tablet', 7, 'open', 'normal', '', 'Mobile, Bug', 0, [
		['c', 4 * H, 'When I attach a photo to a task on my tablet, the progress bar fills and then the file disappears. It works fine on my laptop.'],
		['c', 3 * H, 'Forgot to say: the app is up to date, version 4.2.'],
	]],
	['Recurring tasks duplicate every week', 8, 'open', 'urgent', 'sam', 'Bug', 0, [
		['c', 5 * H, 'Our weekly review task now shows up three times every Monday. It started after we moved the project into a new folder.'],
		['!sam', 4 * H, 'Reproduced it: moving a project copies its repeat rules instead of moving them. Filed it with the planner team.'],
		['sam', 230, 'Thanks for the clear report, Nina. We found the cause and a fix is on its way. Until then, deleting the extra copies won’t affect the original task.'],
		['c', 60, 'Good to know. Do you have an idea of when the fix ships? We have 40 people seeing this.'],
	]],
	['Please delete my account', 9, 'waiting', 'normal', 'priya', 'Account', 0, [
		['c', 3 * D, 'I’m closing my company and would like my account and all of its data deleted.'],
		['priya', 3 * D - 2 * H, 'Sorry to see you go, Ben. To confirm, reply to this email with the word DELETE and we’ll remove the account and everything in it within 7 days.'],
	]],
	['Change the billing email', 10, 'closed', 'low', 'thomas', 'Billing', 0, [
		['c', 4 * D, 'Invoices should go to accounts@example.com from now on instead of my own address.'],
		['thomas', 4 * D - H, 'Done. The next invoice goes to accounts@example.com. You can change it yourself anytime in Settings › Billing.'],
		['c', 4 * D - 2 * H, 'Perfect, thanks.'],
	]],
	['Timeline view shows the wrong dates', 11, 'open', 'high', 'leo', 'Bug', 0, [
		['c', 7 * H, 'On the timeline, every task is drawn one day early. The task pages show the right dates.'],
		['leo', 6 * H, 'Thanks, Henry. Which time zone is set in your profile, and which one is your computer in?'],
		['c', 2 * H, 'Profile says Pacific Time. The computer is on Eastern since I’m traveling this week.'],
	]],
	['Invoice with our tax number', 12, 'open', 'normal', '', 'Billing', 0, [
		['c', 50, 'Our accountant needs the tax number on each invoice. Where can I add it?'],
	]],
	['Chat notifications arrive late', 13, 'waiting', 'normal', 'sam', 'Integrations', 0, [
		['c', 30 * H, 'Notifications from Bramblewood reach our team chat 20 to 30 minutes after the change. Is that expected?'],
		['sam', 28 * H, 'It shouldn’t take more than a minute. Could you turn the integration off and on again in Settings › Integrations and tell me if it’s still late after that?'],
	]],
	['Editing due dates in bulk', 14, 'closed', 'low', 'priya', 'How-to', 0, [
		['c', 5 * D, 'Is there a way to push the due dates of 20 tasks back by a week without opening each one?'],
		['priya', 5 * D - H, 'Yes: in the table view, select the tasks, then right-click Due date and choose Shift dates. You can move them by any number of days.'],
	]],
	['Workspace is slow to load', 0, 'closed', 'high', 'sam', 'Performance', 0, [
		['c', 9 * D, 'Opening our workspace takes almost a minute this week.'],
		['sam', 9 * D - 2 * H, 'We found a slow query that affected larger workspaces and fixed it this afternoon. It should open in a few seconds now.'],
		['c', 8 * D, 'Much better now, thanks.'],
	]],
	['Two-factor codes aren’t arriving', 1, 'open', 'urgent', 'thomas', 'Account', 0, [
		['c', 46, 'I’m locked out: the sign-in code text message never arrives. I’ve tried four times in the last hour.'],
		['thomas', 38, 'Sorry about that, Marcus. Let’s get you back in. Did you change your phone or your number recently? The codes go to a number ending in 42.'],
		['c', 31, 'Ah, that’s it. I switched carriers last week and got a new number. The old one doesn’t work anymore.'],
		['!thomas', 24, 'The account email matches the one on the invoices. OK to turn off text codes once Marcus confirms from that address.'],
		['thomas', 22, 'That explains it. I can turn off text codes so you can sign in with just your password, then you can add the new number in Settings › Security. Can you reply “confirm” from this address so I know it’s you?'],
		['c', 8, 'Confirm! I have a client call at 3, so the sooner the better. Thank you!'],
	]],
	['Discount for a nonprofit', 2, 'waiting', 'low', 'thomas', 'Billing', 0, [
		['c', 4 * D, 'I also volunteer for a small food bank. Do you offer a discount for nonprofits?'],
		['thomas', 4 * D - 3 * H, 'We do: 50% off any paid plan. Send us a document that shows the organization’s nonprofit status and we’ll apply it.'],
	]],
	['Template gallery is empty', 3, 'open', 'normal', 'thomas', 'Bug', 0, [
		['c', 9 * H, 'When I click New project › From a template, the gallery opens but shows no templates at all.'],
		['!priya', 8 * H, 'Free plan accounts made last week are missing the starter templates. Engineering knows; a fix is going out tomorrow.'],
	]],
	['Moving tasks between projects', 4, 'closed', 'low', 'leo', 'How-to', 0, [
		['c', 7 * D, 'Can I move a task to another project and keep its comments?'],
		['leo', 7 * D - H, 'Yes. Drag the task onto the project in the sidebar, or use ⋯ › Move to. Comments, files and subtasks all go with it.'],
	]],
	['Webhook isn’t firing', 5, 'open', 'normal', 'sam', 'Integrations, API', 20, [
		['c', 20 * H, 'Our webhook for completed tasks stopped firing yesterday. The endpoint is up and returns 200.'],
		['sam', 18 * H, 'I see the webhook was paused after five failed deliveries on Tuesday. I’ve turned it back on. Let me know tomorrow whether new events come through.'],
	]],
	['Restoring a deleted project', 6, 'closed', 'high', 'priya', 'Account', 0, [
		['c', 2 * D, 'I deleted a project by mistake. Is there any way to get it back?'],
		['priya', 2 * D - 30, 'Yes, it’s in Trash for 30 days. Open Trash at the bottom of the sidebar and click Restore. Everything comes back as it was.'],
		['c', 2 * D - 45, 'Found it. You saved my week!'],
	]],
	['Offline mode on the phone app', 7, 'waiting', 'normal', 'leo', 'Mobile', 0, [
		['c', 3 * D, 'Does the phone app work offline? I’m often on trains with no signal.'],
		['leo', 3 * D - 5 * H, 'It does for projects you’ve opened recently. Changes you make offline sync when you’re back online. Which projects do you need most?'],
	]],
	['Reminders use the wrong time zone', 8, 'open', 'normal', 'thomas', 'Bug', 16, [
		['c', 2 * D, 'Reminders for tasks come an hour late since the clocks changed.'],
		['thomas', 2 * D - 2 * H, 'Thanks, Nina. We’re testing a fix for this and expect it out tomorrow. I’ll follow up once it’s live.'],
	]],
	['Paying for a teammate who left', 9, 'open', 'low', '', 'Billing', 0, [
		['c', 6 * H, 'Someone left our team last month. Are we still paying for their seat?'],
	]],
	['Comments missing from the daily email', 10, 'open', 'normal', 'priya', 'Bug', 0, [
		['c', 10 * H, 'The daily summary email lists new tasks but not the comments on them anymore.'],
		['priya', 9 * H, 'Thanks, Sofia. Could you check that Comments is turned on in Settings › Notifications › Daily summary?'],
		['c', 7 * H, 'It is. I turned it off and on again and today’s email still has no comments.'],
	]],
	['Setting up single sign-on', 11, 'waiting', 'high', 'thomas', 'Account, Integrations', 0, [
		['c', 3 * D, 'We’d like everyone to sign in through our identity provider. What do you need from us?'],
		['thomas', 3 * D - 3 * H, 'Single sign-on is part of the Business plan, so you’re all set. I’ve sent the setup guide. We’ll need your sign-in URL and certificate.'],
		['!thomas', 3 * D - 3 * H + 5, 'Their admin asked for a call. Offered Thursday at 10.'],
	]],
	['Printing a board view', 12, 'closed', 'low', 'sam', 'How-to', 0, [
		['c', 10 * D, 'Can I print a board so it fits on one page?'],
		['sam', 10 * D - 2 * H, 'Yes: open the board, then ⋯ › Print. Choose Fit to page width, and landscape works best for wide boards.'],
	]],
	['Questions about API rate limits', 13, 'open', 'normal', 'leo', 'API', 0, [
		['c', 11 * H, 'We’re building a sync with our own tools. How many API requests can we make per minute on the Business plan?'],
		['leo', 10 * H, '600 a minute per workspace, with short bursts of up to 100 a second. The response headers tell you how many you have left.'],
		['c', 8 * H, 'Thanks. Can the limit be raised for the first big import?'],
	]],
	['Card declined at renewal', 14, 'open', 'high', 'thomas', 'Billing', 0, [
		['c', 3 * H, 'Our renewal failed and the app says the workspace will be read-only in 3 days. The card is fine and has funds.'],
	]],
	['Keyboard shortcuts on a PC', 0, 'closed', 'low', 'priya', 'How-to', 0, [
		['c', 12 * D, 'The shortcuts in the help center use ⌘. What do I press on a PC?'],
		['priya', 12 * D - H, 'Use Ctrl wherever you see ⌘. Press ? anywhere in the app to see the full list for your computer.'],
	]],
	['Import from a spreadsheet drops rows', 1, 'open', 'high', 'sam', 'Bug, Import', 4, [
		['c', 30 * H, 'I imported a CSV with 312 rows and only 287 tasks were created. No error was shown.'],
		['!sam', 29 * H, 'The missing rows have line breaks inside quoted cells. Waiting on the import fix before replying.'],
	]],
	['Thank you!', 2, 'closed', 'low', 'sam', '', 0, [
		['c', 5 * D, 'Just wanted to say thanks for the quick help last week. Our launch went smoothly.'],
		['sam', 5 * D - H, 'That’s great to hear, Elena. Congratulations on the launch!'],
	]],
	['Guest access for a client', 3, 'open', 'normal', '', 'Account', 0, [
		['c', 2 * H, 'Can I give a client access to one project without them seeing the rest of the workspace?'],
	]],
	['Changing the workspace owner', 13, 'open', 'normal', 'priya', 'Account', 0, [
		['c', 14 * H, 'Our workspace owner is leaving the company next week. How do we make someone else the owner?'],
		['priya', 13 * H, 'The current owner can do it in Settings › Members: click ⋯ beside the new owner and choose Make owner. If they’ve already left, we can do it for you.'],
	]],
	['Search doesn’t find older tasks', 7, 'open', 'low', 'leo', 'Bug', 0, [
		['c', 26 * H, 'Searching for a task I closed in January finds nothing, even with the exact title.'],
	]],
]
