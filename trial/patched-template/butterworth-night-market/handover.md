The kit is ready and `npm run build` passes, as does `npm test`. I didn't run the import, so nothing has been tried inside Taskade yet.

**What's in it**
- **Market Stalls:** your customer's 8 stalls with the five columns. Status has only Applied, Active, On leave and Stopped.
- **App page:** shows the list sorted by pitch number, with a form to apply (stall name and what they sell). Applications go in as Applied, and the page re-reads the list every 30 seconds.
- **New Stall Application:** when a row with status Applied is added, it emails market@example.com the stall name and what they sell. Rows Mei adds with another status send nothing.
- **Stall Helper:** answers questions such as who is on leave or who is at pitch 33.

I removed the example items, `llms.txt` and `context7.json`, rewrote the README for this kit, and pointed one test script at the new files.

**Before you hand it over**
- **The email needs a Gmail account.** Taskade's built-in email only reaches workspace members, so someone has to connect Gmail on that step and turn the automation on. Automations and Gmail both need a paid plan.
- **Test the automation first.** Taskade's docs don't give the file format for this trigger or email step. I copied it from other people's public Taskade exports on GitHub, so a passing build doesn't show it will run.
- **Apply once on the page after import.** Check that the row appears as Applied and the email arrives, which takes about five minutes after the last edit to the list. Also try the page signed out, to see that visitors can read and apply.

**Worth passing on to Mei**
> Anyone who can open the page sees every stall's "Paid until" date and status, including new applicants. Anyone can also send an application, so you may get some junk ones.
>
> The form doesn't ask for a phone number, so you can't reach an applicant who doesn't message you. I can add one if you like.

To import, run this once (a second run creates duplicates):

```bash
TASKADE_API_TOKEN=... TASKADE_WORKSPACE_ID=... npm run import
```

The README lists the steps to do after that. Changes are not committed.

Sources on the trigger and Gmail: [Task Added](https://www.taskade.com/learn/automation/task-added), [Gmail integration](https://www.taskade.com/learn/connect/gmail-integration), [automation actions](https://www.taskade.com/learn/automation/actions.md).
