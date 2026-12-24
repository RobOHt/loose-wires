Colleen's kit is ready and `npm run build` passes: 1 list, 1 helper, 1 automation and 1 app page. `npm test` passes too. I haven't run the import or committed anything.

**What's in it**
- **Tool Shelf:** her five columns and all eight rows. "Tool" is each row's name, so Taskade may label that column differently.
- **Page:** a searchable tool table, the "Offer us a tool" form and a chat with the helper. It reads straight from the list and refreshes every 15 seconds.
- **Shelf Helper:** answers "do we own…?" and "what's in bin…?", and doesn't count Offered tools as owned.
- **Automation:** when Condition changes to Broken and Status is On The Shelf or Out, Status becomes Being Fixed.

**One choice to check with her:** the automation leaves Offered tools alone, so someone offering a broken tool doesn't move it out of Offered. If she accepts a broken one, she'd set its Status by hand.

**Not tested in Taskade.** I based the formats on Taskade's docs and other people's public exported kits, and ran the page's list and offer code against a mocked response. The chat and automation haven't run at all. After importing:
1. **Page connection:** check that the eight tools show. If they don't, the import gave the list a new ID; put it (and the helper's) in `apps/tool-shelf/src/config.ts`.
2. **Automation:** turn it on if it's off, change an On The Shelf tool to Broken, and check the Status. Then change both back.
3. **Helper:** turn on public access so the chat on the page works, then ask it about bin 15.

**Tell Colleen before she shares the page**
- Anyone with the link can see the list and submit offers.
- With public access on, anyone with the link can also chat with the helper, which may use her AI credits.
- Automations need a paid Taskade plan, so a Free workspace can't import this kit as it is.

**Other repo changes:** I removed the example items and their folder notes, and rewrote `README.md` with these setup checks. The script tests relied on the examples, so I copied those into `fixtures/template-kit/` and pointed `scripts/test-round-trip.ts` there. The import doesn't read that folder.
