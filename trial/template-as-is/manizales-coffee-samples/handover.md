The kit for Hernán is built and `npm run build` passes, as does `npm test`. I did not run the import, and **nothing has been tried in a real Taskade workspace yet**.

**What's in it**
- **Sample Lots:** the six columns and all eight lots. Lot is the row title.
- **Sample Requests:** Buyer, Email, Lot and Grams, empty.
- **Lot Assistant:** reads Sample Lots only, so it never sees buyers' emails. It's used inside Taskade, not on the public page.
- **Automation:** the page form saves the request, then emails the buyer a thank-you naming the lot.
- **App page:** the lot table, re-read every 10 seconds, and the request form. Sold lots appear in the table but can't be requested.

**Do these after `npm run import`**
1. **Connect the family's Gmail** in the automation's email step, check To, Subject and Body, and turn it on. Taskade's built-in email only reaches workspace members, so buyers need Gmail. The form fails until the automation is on.
2. **Set access** under Publish → "Who can use this app's data": Sample Lots to "Anyone can view", Sample Requests to "Signed-in users only". Never "Anyone can view and change".
3. **Test once:** change a score and watch the page, send a request to your own email, and ask the assistant about unsold natural lots.

The workspace needs a paid plan, because Free can't import automations.

**What could break on import**
Taskade's docs don't describe the inside of these files. I copied the formats from other people's public exports, such as [a public repository]. Check these in particular:
- **Email step:** the name of the message body field is my guess.
- **Page links:** I expect the import to update the list and form ids in the page code. If the page shows no lots or can't send, compare `apps/default/src/ids.ts` with the imported ids.
- **Values:** check that dropdowns and numbers look right, including Grams on a new request.

**Tell Hernán**
- Anyone with the page link can see all six columns, including scores, bags and status.
- The form is public, so someone could enter another person's address and Gmail would send them the thank-you.
- A column added later won't appear on the page without a code change.
- Nothing records whether a requested sample has gone out, which is how the Japan and Norway mistakes could happen again. Marking each request done when it ships would cover that, or I can add a Sent column.

**Other changes to the repository**
I removed the example items, their folder notes, `llms.txt` and `context7.json`, and rewrote the README. The template's tests used those examples, so I copied them to `fixtures/example-kit/` and pointed the test there. Nothing is committed.
