The kit is built and `npm run build` passes (4 items: the list, the helper, the automation, the page). I didn't run the import, and nothing is committed.

**What's in it**
- **Nets in the Loft:** your six rows, with Boat, Metres torn (number), Needed by (date) and Status (Waiting, On the floor, Done).
- **Loft Helper:** it reads the list, skips Done nets and puts the earliest date first.
- **Email:** a net added on the page sends the boat, date, net and metres to loft@example.com.
- **Page:** shows the list, rechecks it every 10 seconds, and adds new nets as Waiting.

The example items are gone from the kit. The template's tests relied on them, so I moved copies to `fixtures/example-kit/`, which isn't imported, and pointed the tests there. `npm test` passes.

**Tell the customer before they rely on it**
- **Email setup:** they need to connect a Gmail account and switch the automation on. It needs the Pro plan or higher. Taskade's built-in email only reaches workspace members, so I used Gmail.
- **Rows typed in Taskade:** these send no email, only nets added on the page.
- **Publishing:** if the page is public, anyone with the link can see the list and add nets, which also sends email.

**Not tested against Taskade**

The build only checks the files' structure, so check these right after the import:

| Guess | If it's wrong |
|---|---|
| How the page reads rows, adds them and starts the email (I found no public documentation) | The page shows an error or can't send |
| The import updates the list and automation ids used inside the page | Same; the ids are at the top of `apps/net-loft/src/taskade.ts` |
| The stored format of dates, columns and the new-row trigger values in the email | Empty cells in the list or blanks in the email |

The `README.md` now has a five-step check for this. The quickest test is to open the page, confirm six nets, then add a test net and see that the row and the email both arrive. If the page fails, asking Taskade's app builder (Taskade EVE) to connect it to the Nets in the Loft list should be the shortest fix.

Sources for the formats: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles), [automation actions](https://docs.taskade.com/automations/automation/actions), [integrations reference](https://docs.taskade.com/automations/automation/comprehensive-integrations) and [taskade/mcp](https://github.com/taskade/mcp).
