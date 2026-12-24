I've turned the template into Farida's kit, and `npm run build` passes. I didn't run the import.

**In the kit**
- **Client Tanks:** her six tanks, with her columns. The client name is the row's own text, and Water is a Fresh / Salt / Brackish dropdown.
- **Extra Visits:** empty, with Client, Problem, Phone and Preferred Day.
- **Page:** the tank list, re-read every 10 seconds, plus the request form. I added a technician filter and "Overdue" / "Today" markers for the sick-day problem.
- **Email:** a new row in Extra Visits sends the client, problem and phone to service@example.com through Gmail.
- **Assistant:** "Tank Helper", which reads Client Tanks.

The example items are gone.

**How far it's tested**
The page type-checks, and against a mock of Taskade it showed the six tanks, picked up edits and sent a request. Nothing has run in real Taskade. The column, data and automation formats come partly from Taskade's docs and partly from other people's public exports, so check these after the import:

1. **List ids:** the page refers to the two lists by the kit's ids, and I couldn't confirm the import updates them. If the page can't load the list, put the real project ids in `apps/client-tanks/src/ids.ts`.
2. **Email:** this is the least certain part, especially whether Problem and Phone fill in. Connect Gmail, turn the automation on and send a test request.

`README.md` has the full checklist.

**Tell Farida before it goes live**
- **Client list is visible:** anyone who can open the page sees every client, area and technician. A client using it to request a visit would see all the others, so keep the link internal unless she accepts that.
- **Email address:** `service@example.com` is a placeholder domain that can't receive mail. She needs to give a real inbox.
- **Setup:** the workspace needs a paid plan for the automation, and someone has to connect a Gmail account.
- **Delay:** Taskade's docs say the email goes out about 5 minutes after the new row's last edit, so it isn't instant.

**Changes to the template's scripts**
- I edited `scripts/assemble.ts` so the Extra Visits list is created before the automation that watches it.
- `npm test` now has 4 round-trip failures. Those tests read the example files I removed, and all tests pass on the original commit. It doesn't affect the build or the import.

Nothing is committed.
