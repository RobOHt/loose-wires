The kit is ready and `npm run build` passes, but **don't promise the customer the 7am email yet**. I haven't run the import, and the page hasn't been run inside Taskade, only compile-checked.

**What's in it**
- **List:** "generators in shop" with their seven rows and five statuses. The customer name is the row title, not a separate column.
- **Page:** shows the list and re-reads it every 5 seconds, so changes made in Taskade appear. Their boys can add a gen, and it starts as "just came in".
- **Helper:** "Shop Helper" answers who owes the most, which are waiting for parts and which are ready. They chat with it in Taskade, not on the page.
- **Automation:** set for 6:00 Lagos time, because Taskade says a scheduled run [can start up to 30 minutes late](https://help.taskade.com/en/articles/10477405-schedule-automation-trigger).
- **Small extra:** the page shows the total owed and flags a ready or collected gen with money still owing, which is the mistake they described.

The example projects, agents, automations and app are gone, and I updated the manifest and READMEs.

**Fix before you hand it over**
1. **The automation is partly guesswork.** I found no published names for the schedule, task search or email steps, so I inferred them and marked each `"valid": false`. After import, check each step or rebuild it in Taskade (schedule, find ready tasks, send email), then run it once. If the import rejects the kit, remove `automations/ready-not-collected.json`, rebuild, and make the automation by hand.
2. **`gens@example.com` will never receive anything**, since `example.com` is a reserved domain. Ask for their real address. Taskade's built-in email also [appears to send only to you or a verified workspace member](https://docs.taskade.com/automations/automation/actions) (I only got a summary of that part of the page). Any other address needs the Gmail or Outlook step.
3. **`npm test` now has 3 failures**, so the GitHub check will fail if you push. Those tests look for the example files I removed (`research-agent.json`, `roadmap.json`). I left the test scripts alone; I can point them at their own sample files if you want.

The import needs a paid plan because of the automation. Run it only once, or everything gets created twice.

**You can send the customer this:**
> Your list, page and helper are ready to set up. For the morning message, which email do you really check? gens@example.com cannot receive mail.
