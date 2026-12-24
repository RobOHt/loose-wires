The kit for Mei Fong is ready. `npm run build` and `npm test` pass, and the page code type-checks. I did not run the import, so nothing has been tried in a live Taskade workspace.

**What's in it**
- **Market Stalls:** the eight stalls, with Stall, Sells, Pitch number, Paid until and Status (Applied, Active, On leave, Stopped). The stall name is each row's title, so that column may not be headed "Stall" in Taskade.
- **Market Helper:** answers questions such as who is on leave or who is at pitch 33. It's in the workspace only, not on the public page.
- **Stall Application:** adds the applicant as Applied, then emails the stall name and goods.
- **App page:** shows the list, refreshes about every 15 seconds and has the application form.

I removed the example items. I also replaced the README, deleted the four folder READMEs that described the examples, and adjusted `scripts/test-round-trip.ts`, which depended on the example files.

**Sort these out before she uses it**
1. **The email address:** `market@example.com` is a reserved example address, so no mail will reach her. Get her real one and change `recipientEmail` in `automations/stall-application.json` before you import.
2. **Privacy:** she asked for the page to show whatever is in the list, so anyone with the link sees who has paid until when, and who has stopped. Tell her; hiding those two on the page is a small change.
3. **No contact details:** the form asks only for stall name and goods, as her columns do. She has no way to reach an applicant unless they find her. A phone number field would fix that, kept off the public page.

**Check right after the import**

The template doesn't document how a page reads and adds rows, or how columns, forms and email steps are written. I copied those formats from public exports of other Taskade apps.
- **List on the page:** it should show all eight stalls with pitch, date and status. The page refers to the list and the automation by the ids in `apps/night-market/src/config.ts`. I couldn't confirm that the import keeps or updates them, so if the list doesn't load, check those first.
- **Application:** send a test one. You should get one new Applied row and one email. Check that the automation is switched on.
- **Live update:** move a stall to another pitch in Taskade and watch the page follow.

The workspace needs a paid plan, because Free can't import automations. Import only once, or everything is created twice. The form is also open to anyone, and each submission adds a row and sends an email.
