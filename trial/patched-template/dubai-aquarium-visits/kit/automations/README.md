# automations/

One JSON file for each automation. The format is `FlowTemplateV2`: `version: "2"`, one `trigger` and a list of `actions`.

| File | Trigger | Action |
|------|---------|--------|
| `weekly-digest.json` | A webhook | An AI agent writes a digest of the week |
| `new-task-notification.json` | A webhook | Slack gets a message in `#tasks` |

- An import with automations needs a paid plan, and a webhook trigger needs Pro or above.
- An automation with a webhook trigger stays off after the import. Turn it on in Taskade.
- A step that uses an outside account, such as Slack, needs that account in your workspace. A kit never holds its credentials.

`npm run validate` checks each file against the format.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- Automations in Taskade: [Automations Overview](https://docs.taskade.com/automations/automation)
