# projects/

One JSON file for each project. The format is a taskast `Root`: `type: "root"` with exactly one child node. Each task is a node with `text.ops` and `children`.

| File | What it holds |
|------|---------------|
| `generators-in-shop.json` | The generators in the shop |

`npm run validate` checks each `.json` file against the format.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- Projects in Taskade: [Project Views](https://docs.taskade.com/workspaces/workspaces/project-views)
