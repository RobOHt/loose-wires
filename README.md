# Loose Wires

A check for Taskade App Kits, a trial with ten customers, and two patches.

**[Open the page](https://roboht.github.io/loose-wires/)** · [An app from the practice round, live on Taskade](https://scaffolds-up.taskade.site)

![Three real imports of one customer's kit into Taskade: the empty start page, the list with two empty columns, and the full list](docs/uat/chrome-top.png)

## What I found

[taskade/app-kit-template](https://github.com/taskade/app-kit-template) lets a coding agent turn a customer's message into an app that you import into Taskade. I gave Claude Code the messages of ten customers, once with the template as it is and once with a patch.

| | Template as it is | Patched template |
| --- | --- | --- |
| Kits that pass the template's own checks | 10 of 10 | 10 of 10 |
| Kits that the import accepts | 9 of 10 | 10 of 10 |
| **Apps that open** | **2 of 10** | **10 of 10** |
| Lists with every column filled, once the app's name is right | 8 of 10 | 10 of 10 |
| Cells that can be read, once the app's name is right | 326 of 373 | 373 of 373 |
| Price of the ten runs | 11.46 dollars | 7.68 dollars |

**The name.** The template names an app after its file, such as `app-scaffolds-up`. Taskade opens only the app called `default`. The import says "successful" and the customer sees the empty start page.

**The lists.** The template does not say how Taskade stores a choice or a date. Eight of the ten agents found out by reading apps that strangers had exported to GitHub, and their lists were right. The other two never found one. One of their lists has two empty columns, and the import refused the other.

[docs/live-checks.md](docs/live-checks.md) has every case that I tried on the real product.

## The patches

- [`patches/app-kit-template.patch`](patches/app-kit-template.patch) goes on `main` with pull request #7 (`d41c297`) merged. The trial used `main` at `3e120a0`, and the patch and its tests also pass on `855667a` from later that day. It fixes the app's id and the order of the ids, adds the missing instructions and an example app that reads a list, and makes `npm run build` say what to write instead. The template's 52 checks pass, and there are 19 new ones.
- [`patches/mcp-v2-generator.patch`](patches/mcp-v2-generator.patch) goes on [taskade/mcp](https://github.com/taskade/mcp) `07eb164`. The v2 generator fails for 7 of the 62 actions in its own spec, `getProject` and `listProjects` among them, because one pattern takes `Project/properties/icon` for a schema name. With the patch all 62 generate, the 186 tests pass with 63 new ones, and the file it generates today does not change.

## Check your own kit

On [the page](https://roboht.github.io/loose-wires/#check), or here with Node.js 22.18 or later:

```bash
git clone https://github.com/RobOHt/loose-wires && cd loose-wires && npm ci
npm run check -- path/to/kit        # a folder, a .tsk, a .zip or dist/workspace.json
npm run check -- owner/repo         # a public repository made by Export to GitHub
```

It reads the app's syntax tree and follows ids through constants, imports and helper functions. It exits with 1 when something is loose. On the twenty kits of the trial it names the fault in all eight that failed and flags none of the twelve that worked. I also ran it on 36 kits that people exported from Taskade to public repositories, to keep false alarms out.

## How the trial worked

1. A separate agent wrote 14 customers without seeing any of this, four to practise on and ten for the test ([bench/briefs.json](bench/briefs.json)).
2. I froze the patch, the customers and the scorer in commit [`dab3708`](https://github.com/RobOHt/loose-wires/commit/dab3708), and then ran the ten once with each template ([bench/run.ts](bench/run.ts)). Both sides got the same words, Claude Code and Claude Sonnet 5.6.
3. The scorer ([bench/score.ts](bench/score.ts)) uses each app in Chrome. It renames every row first, as if the customer had edited the list in Taskade, so a list typed into the code does not count.
4. The runs used [a local stand-in](bench/standin.ts) for the import and the app gateway. [A test](tests/standin.test.ts) holds it to answers that I recorded from the live product. I also took three kits of the trial to Taskade, both from the net loft in Dalvík and the refused one from Izmir, and each did what the stand-in had said.

Every kit, with the agent's own handover note and its score, is in [trial](trial).

**Changed after the freeze.** I corrected two mistakes in the scorer, for both sides alike. It glued neighbouring texts together, so that it missed dates that were on the page. And it called a form broken when the form went to an automation, which the stand-in cannot run.

**Two kits got around the template.** Their agents gave them the shape of an exported kit. The template then keeps the names, and the apps opened.

**Not tested.** Automations, because a free workspace cannot import them. The template shows only a webhook trigger, so the agents guessed the rest or copied it from strangers' kits. That is the next thing it should explain. Two agents also changed the assembler so that a list stands before the automation that watches it. I could not check whether Taskade needs that.

To repeat the trial, `sh bench/prepare.sh` makes the two templates. The scorer also needs a copy of the files that every Taskade app shares (`PLATFORM_DIR`). They belong to Taskade and are not here.

## Tests

`npm test` runs 56 tests. Two of them recount the numbers above from the files in `trial`. `node site/uat.ts <address>` walks through the page in Chrome, on a phone screen and in Safari's engine. The screenshots in [docs/uat](docs/uat) are from the published page.

## An earlier version

On December 22 I published a page called Taskade FDE Rail. It modelled Taskade's scripts in my own code and never ran them. One of its findings was both real and new, the generator fault above. This repository replaces it.

## Licence

My code is under the [MIT licence](LICENSE). The kits in `trial` and `site/samples` started from taskade/app-kit-template, which is Taskade's and also [MIT](LICENSE-app-kit-template). This is my own project, and Taskade did not commission or endorse it.
