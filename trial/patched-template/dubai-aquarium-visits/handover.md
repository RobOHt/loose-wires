The kit is ready to import. `npm run build` and `npm test` pass, and I haven't run the import or committed anything.

**What's in it**
- **Client Tanks:** Farida's six tanks. Client is the name of each row, followed by Area, Litres, Water, Next Visit and Technician.
- **Extra Visits:** empty, with Client, Problem, Phone and Preferred Day.
- **App page:** the tank list, earliest visit first, and the request form. It re-reads the list every 10 seconds, so changes made in Taskade appear without reloading.
- **Automation:** a new row in Extra Visits emails service@example.com through Gmail. The client, problem and phone are in the message.
- **Assistant:** one, Tank Assistant, which reads Client Tanks.

The example items are gone. I also changed six lines in `scripts/test-round-trip.ts`, because three tests looked for the examples by name. In `manifest.json` I renamed the kit "Aquarium Visits" and put your name as author.

I checked the page against stand-in data: the six tanks displayed correctly and the form saved the right fields. Nothing has run in Taskade yet.

**After you import**
1. **Connect Gmail and turn the automation on.** It needs a paid plan.
2. **Check the automation's two steps.** The template has no example of this trigger or of Gmail, so I wrote them from Taskade's docs, including an older revision for the internal names. The build doesn't check those names. The trigger should point at Extra Visits.
3. **Send a test request from the page.** Taskade says this trigger fires about 5 minutes after the last edit, so the email won't be instant.

**Tell Farida**
- **Email address:** `service@example.com` looks like a placeholder, so get the real one. Taskade's built-in email step would avoid Gmail, but it only reaches verified workspace members.
- **Who can see the page:** anyone who can open it sees every client's name, area and visit date. If clients will use the form, she should decide whether that is acceptable, or ask for a form-only page.
- **Fourth technician:** only Ramil, Sunil and Joseph appear in her list. Technician is free text, so she can type the fourth name.

**A mistake on your machine:** while looking for my scratch folder, I picked another temp folder by accident (`tmp.AOhNGtwqfC`, a copy of this template linked to `moose-jaw-tool-library-1`). I overwrote its `tsconfig.json` and added `run.tsx` and `t/`. I removed the additions and restored the file from that linked kit, whose copy matches the template's. If something was using that folder around 17:17, rerun it.

Sources for the automation format: [Taskade's integrations reference](https://docs.taskade.com/docs/automations/automation/comprehensive-integrations), its history in [taskade/docs](https://github.com/taskade/docs), and the [Task Added trigger help page](https://help.taskade.com/en/articles/10475712-task-added-automation-trigger).
