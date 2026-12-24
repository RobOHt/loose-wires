I've turned the template into your kit, and `npm run build` passes. I did not run the import, so nothing has been tried in Taskade yet.

**What you get**
- **Reserve Repacks:** your seven rigs, with Status as a choice of Flying, In the loft or Grounded.
- **Drop-Offs:** an empty list, filled by the form on the page. "Left on" is set to today automatically.
- **Desk page:** large rows, earliest date first, each with a big **YES** or **NO** for "may it fly?". It re-reads the list every 30 seconds.
- **Desk Helper:** answers whether a rig may fly and which repacks come next. You use it in Taskade; **it is not on the desk page**, so jumpers can't ask it there.
- **Automation:** changing Status to Flying sets Jumps since service to 0.

**How the page decides**
- **YES** needs Status Flying and a due date that has not passed. An overdue rig shows NO even if it still says Flying.
- On the due date itself it says **YES, LAST DAY**. If a rig must not fly on that day, tell me and I'll change it.
- A missing or unreadable date is NO. Yellow means 14 days or fewer.
- Vó Nair is 7 days overdue today, and already Grounded.

**Check these before the desk relies on it**

The template had no examples of list columns, page data or this kind of automation. I copied those formats from Taskade apps other people have published on GitHub, so they could be wrong in your workspace.

1. **Page:** it shows the same seven rigs and dates as the list, and a changed date appears within a minute. If it says CANNOT READ THE LIST, the import gave the lists new ids; `README.md` says where to put them.
2. **Form:** a test drop-off arrives in Drop-Offs with all four values.
3. **Automation:** it is switched on, and changing a rig to Flying really zeroes its jumps.
4. **Helper:** "May Vó Nair fly?" gets a no.

**Before you import**
- The automation needs a paid Taskade plan; a Free workspace cannot import it.
- Import only once, or you get two copies of everything.
- If you publish the page by link, anyone with the link can see the owners' names and send drop-offs.

When you repack a rig, enter the new date **first**, then set it to Flying.

I tested the page in a browser with your rows and a stand-in for Taskade, and all tests (`npm test`) pass. Removing the example items broke four of those tests, so I moved copies of the examples to `fixtures/sample-kit/` for them to use. I also replaced the template's README with one for your kit. Nothing is committed.
