# automations/

One JSON file for each automation. The format is `FlowTemplateV2`: `version: "2"`, one `trigger` and a list of `actions`.

| File | Trigger | Action |
|------|---------|--------|
| `ready-not-collected.json` | Every day, 6:00 Lagos | Finds ready generators and emails the list. Step names are unconfirmed, see the main README |

- An import with automations needs a paid plan. Turn the automation on in Taskade after you check it.
- A step that uses an outside account, such as Slack, needs that account in your workspace. A kit never holds its credentials.

`npm run validate` checks each file against the format.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- Automations in Taskade: [Automations Overview](https://docs.taskade.com/automations/automation)
