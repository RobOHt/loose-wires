# TASKS.md

<!-- An example of the build ledger that Taskade EVE keeps in the workspace of each Taskade Genesis app. The import reads only the .json files of this folder. The format: https://github.com/taskade/tasks.md -->

## Requirements [3/4]

  States: OPEN | BUILT(!evidence) DEFAULTED(@the default you chose) DECLARED(@what only the user can supply)
  - Two AI agents, one for research and one for writing: BUILT - npm run validate lists research-agent.json and content-writer.json, each with 3 commands - closed 2026-12-23 09:50 UTC
  - A digest of the week: DEFAULTED - @a webhook starts the digest for now. For a schedule, change the trigger of Weekly Digest in Taskade - closed 2026-12-23 09:52 UTC
  - A Slack message for each new task: DECLARED - @connect your Slack account, then turn on New Task Notification - closed 2026-12-23 09:52 UTC
  - A table view of the roadmap: OPEN

## Done

2026-12-23 09:52 UTC - Example kit shipped
  - What changed: added two projects, two AI agents, two automations and the Hello World app.
  - Where it lives: projects/, agents/, automations/ and apps/, with one JSON file for each item.
  - Next: connect Slack, then build the table view of the roadmap.

## Knowledge

2026-12-23 09:52 UTC - Facts for the next change
  - An import always creates new items, so a second import gives a second copy of the kit.
  - Both automations start from a webhook. They stay off after an import until a person turns them on.
  - The id of an item comes from its file name, so a new file name gives a new id.
