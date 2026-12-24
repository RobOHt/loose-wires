The kit is ready to import. `npm run build` and `npm test` both pass, and I did not run the import. The page and automation haven't been tried in a real Taskade workspace.

**What's in it**
- **Foster Cats:** your customer's seven cats, with the columns and four statuses they listed.
- **Adoption Requests:** an empty list with Person, Phone, Cat and Other pets (Yes or No).
- **Cat Helper:** one agent that reads Foster Cats only, so it never sees phone numbers.
- **The page:** shows every cat and refreshes every 30 seconds. Visitors can request any cat that is Ready for a home.
- **The automation:** emails photos@example.com through Gmail.

I removed the example items and rewrote the README files. I also pointed `scripts/test-round-trip.ts` at the new files, because it expected the examples.

**Before the email works** (it needs finishing in Taskade)
1. **Set the condition.** On the trigger, check the list is Foster Cats and the field is Status, then set **Only when value becomes: Ready for a home**. I couldn't find how to write that setting in the file, so without it *any* status change counts.
2. **Fill in the message.** Replace `[insert the cat]` and `[insert the foster home]` using Taskade's variable picker. If the picker doesn't offer them, the automation needs an extra step that looks up the cat.
3. **Connect Gmail last, then test with one cat.** Taskade's built-in email only reaches workspace members, so a photographer outside it needs Gmail or Outlook. Connecting it can switch the automation on straight away.

The trigger and Gmail step names come from Taskade's docs, but the file layout around them is my best reconstruction. If either step looks empty or broken after import, rebuild it in the editor.

**Tell your customer**
- **Privacy:** before sharing the page, check in the Publish menu who can open it and use each list. Visitors must not be able to read Adoption Requests or edit Foster Cats. The page also shows foster homes' first names to anyone who can open it.
- **No email for current cats:** Karabiber, Turşu Bey and Gece Yarısı are already Ready for a home, so the photographer needs telling about them by hand.
- **Photographer's address:** `photos@example.com` is a placeholder domain that won't receive mail, so they need the real one.
- **Cat Helper:** it isn't built into the page. Volunteers chat with it in Taskade.
- **Ages:** "Age in months" is a plain number, so it won't go up by itself.

The import needs a paid Taskade plan because of the automation.

Sources for the trigger: [Custom Field Updated help article](https://help.taskade.com/en/articles/9942144-task-custom-field-updated-trigger), [Taskade's field-updated page](https://www.taskade.com/learn/automation/field-updated) and the [taskade/docs repository](https://github.com/taskade/docs).
