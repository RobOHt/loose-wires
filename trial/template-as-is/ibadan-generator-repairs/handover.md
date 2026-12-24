I've turned the template into the generator shop kit, and `npm run build` passes. I didn't run the import, so none of it has been tried in a real Taskade workspace.

**What's in it**
- **List:** "generators in shop" with the seven rows as typed. The customer is the row name, so it's the first column and may not be headed "customer".
- **Helper:** Shop Helper reads that list and answers who owes the most and which are waiting for parts.
- **Automation:** it runs at 6:45 AM Lagos time, so the email should arrive by 7. An AI step picks out the `ready` rows and writes the email.
- **Page:** it shows the list, rechecks every 15 seconds, and adds new generators as `just came in`.

I removed the example items and replaced the README with short notes on this kit.

**Sort out before handing over**
- **The email won't arrive as written.** `gens@example.com` is a placeholder domain that can't receive mail. Taskade's built-in email also sends only to you or a verified member of the workspace. Put the customer's real address in the "Email it to the owner" step and add it as a member.
- **Plan:** a Free workspace can't import automations, so theirs needs a paid plan.
- **Privacy:** anyone who can open the page can see names and balances and add rows. Don't share the link beyond the shop without a password or sign-in.

**Check after the one import**

Taskade's public docs don't cover the column, page or automation formats, so I copied them from exported Taskade apps on GitHub.
1. **Page:** it should show all seven rows. This is the biggest risk, because the list's ID is written into the page code and I couldn't confirm the import keeps it pointing at the new list.
2. **Two-way changes:** change a status and a date in Taskade and watch the page. Then add a test row from the page and check every column in the list.
3. **Helper:** "who is owing me the most" should start with chief odunlami guest house, ₦68,000.
4. **Automation:** run it once. The email should list only engr kolade bashorun and mr festus barbing saloon, and the run history shouldn't show the email step as skipped. Then make sure it's switched on.
