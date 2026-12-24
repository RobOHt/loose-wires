# agents/

One JSON file for each AI agent. The format is `AgentTemplate`: `version: "1"` and a list of `commands`.

| File | What it holds |
|------|---------------|
| `research-agent.json` | Research Agent: investigate a topic, make a deep analysis, compare alternatives |
| `content-writer.json` | Content Writer: write a blog post, write a social post, edit and improve a text |

- `description` tells the agent its role. Write it in full sentences.
- Each command has an `id`, a `name`, a `prompt` and a `mode`.
- The examples name no AI model, so each agent uses the default model of Taskade.

`npm run validate` checks each file against the format.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- AI agents in Taskade: [AI Agents Getting Started](https://docs.taskade.com/ai-features/ai-features/ai-agents-getting-started)
