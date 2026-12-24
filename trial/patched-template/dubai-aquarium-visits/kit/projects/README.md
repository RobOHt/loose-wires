# projects/

One JSON file for each project. The format is a taskast `Root`: `type: "root"` with exactly one child node. Each task is a node with `text.ops` and `children`.

| File | What it holds |
|------|---------------|
| `getting-started.json` | A checklist for the first import |
| `roadmap.json` | A product roadmap with two phases |
| `TASKS.md` | An example of the build ledger that Taskade EVE keeps in the workspace of each Taskade Genesis app. The import does not read it |

`npm run validate` checks each `.json` file against the format.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- The ledger: [taskade/tasks.md](https://github.com/taskade/tasks.md)
- Projects in Taskade: [Project Views](https://docs.taskade.com/workspaces/workspaces/project-views)
