The kit is ready to import and `npm run build` passes, but **the Broken → Being Fixed automation won't work until you finish it in Taskade.** I did not run the import.

**What's in the kit**

| Item | What it does |
|---|---|
| Tool Shelf list | Her five columns and all 8 starter tools |
| App page | Shows the list and has an "Offer us a tool" form (tool and condition, saved as Offered) |
| Shelf Helper | One AI helper that reads the list, for questions like "what's in bin 15?" |
| Automation | Meant to set Status to Being Fixed when a tool becomes Broken |

The page re-reads the list when someone comes back to it and every 30 seconds, so her edits in Taskade show up.

**Finishing the automation**

Taskade's docs name the [trigger and action](https://docs.taskade.com/docs/advanced-workflows/comprehensive-integrations), but I found no example of how to write them in a kit file. My JSON is a best guess, marked unfinished so it should stay off. After importing:

1. **Trigger:** set it to Tool Shelf, field Condition, "Only when value becomes" Broken. Without that last setting, any change to Condition would mark the tool Being Fixed.
2. **Action:** point Task ID at the tool from the trigger, and set only Status to Being Fixed.
3. **Test:** turn it on and change a tool to Broken, then another to Worn. Only the Broken one should move to Being Fixed.

If the steps don't load, add those two by hand. The same instructions are in `automations/README.md`.

**Before you hand it to Colleen**
- **Paid plan:** a Free workspace can't import automations.
- **Import once:** a second import makes a second copy of everything.
- **Public page:** if she shares it openly, anyone with the link can see the list and add offers, including junk.
- **Broken offers:** a tool offered as Broken stays Offered, since nobody changed its condition.
- **Not tried live:** the page and helper haven't run in Taskade, so after import, check that the columns fill in and try one offer.

**Other changes**
- I removed the example items and rewrote `manifest.json`, the main README and the folder READMEs.
- Three of the template's script tests relied on the removed examples, so I pointed them at the new files in `scripts/test-round-trip.ts`. `npm test` passes.
- Nothing is committed yet.
