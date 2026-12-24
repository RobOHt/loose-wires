The kit is ready. `npm run build` and `npm test` pass, and I did not run the import.

**In the kit**
- **Reserve Repacks:** your seven rows.
- **Drop-Offs:** empty.
- **Desk Helper:** answers whether a rig may fly and which repacks come next.
- **Automation:** when a rig's Status changes to Flying, Jumps since service becomes 0. Editing the jumps of a rig that is already Flying does not reset them.
- **Desk page:** the rigs with the earliest date first, large black text, a red "NO" with the reason, and the drop-off form. It rereads the list every 30 seconds.

**Tell the customer now:** Vó Nair's repack date, 17/12/2026, is seven days past as of today (24/12). The list already has it as Grounded.

**Choices I made, for the customer to confirm**
- A rig may fly only if it is Flying **and** its date has not passed. On the due date itself it may still fly.
- A passed date shows "NO" even if the status says Flying.
- "Rig" in Reserve Repacks and "Jumper" in Drop-Offs are the row's own text, not extra columns.
- The helper is used inside Taskade. It is not a chat box on the desk page.

**Not tested in Taskade**
I rendered the page with stand-in data, and the seven verdicts came out right. The automation has never run. The template has no example of this kind, so I followed Taskade's docs and other people's public Taskade exports on GitHub. The import can succeed and the automation still not work, so check these before the desk relies on it:

1. The automation is switched on.
2. Change an "In the loft" rig to Flying: its jumps become 0. Then restore the row.
3. Change a date in Taskade: the page follows within 30 seconds.
4. Send one drop-off from the page: it appears in Drop-Offs with all its fields.
5. Ask Desk Helper about Vó Nair: the answer should be no.
6. Look at the page from two metres on the hangar screen.

The workspace needs a paid Taskade plan, because Free cannot import automations. Import only once, or everything is created twice.

I also replaced the template's README with one for this kit, and updated `scripts/test-round-trip.ts`, which looked for the removed example files and would have failed your CI. Nothing is committed.
