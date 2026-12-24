# What I checked on the real Taskade

All of this is from December 24, 2026, in my own workspace on the Free plan, through the public import route (`POST /api/v1/bundles/{workspaceId}/import`) and the apps that it made. I deleted the test apps afterwards, except the one that the page links to.

A Free workspace refuses a kit that holds an automation, so I took the automation out of every kit first and changed nothing else, unless the table says so.

The template is `taskade/app-kit-template`. "Main" is commit `3e120a0`, and "#7" is the head of pull request 7, `d41c297`.

## Does the app open?

| What I imported | What happened |
| --- | --- |
| The example kit of #7 with one agent and no automations, as the README says for Free | "Import successful", 1 app. Preview App shows Taskade's empty start page, and `list_my_apps` lists no app. The app still counts toward the limit of three |
| The same bundle with the app id changed from `app-hello-world` to `default` | The app opens. `docs/live/hello-world-id-default.png` |
| The example kit of main with the id `default` | The app opens |
| A kit that Claude Code made from the template, as it left it | Empty start page. `docs/live/paisley-as-is.png` |
| The same kit with the id `default` | The app opens, with two columns empty. `docs/live/paisley-id-default.png` |
| A kit that Claude Code made from the patched template | The app opens with every column. `docs/live/paisley-patched.png`, and <https://scaffolds-up.taskade.site> |
| The kit of a test customer from the template as it is, with the id `default` | The app opens. Every date reads "No date" and every status is missing. `docs/live/dalvik-id-default.png` |
| The kit of the same customer from the patched template | The app opens with every date and status. `docs/live/dalvik-patched.png` |
| An app without `src/main.tsx` | Build error. Adding the file afterwards is refused, because Taskade protects it |
| `main.tsx` that imports `index.css`, without `index.css` in the kit | Build error |
| `main.tsx` that imports no CSS | The app opens |

`@/components/ui/*` resolves in an imported app, and its classes are missing from the stylesheet. A `Button` has no colour and no padding. That is why the patched example uses plain elements.

## What does the import do with ids?

| In the app source | After the import |
| --- | --- |
| `'proj-roster'`, the id that the template builds | The new id. The app reads the rows |
| `'agent-helper'` | The new id |
| `'roster'`, the file name | Unchanged. The app gets 404, "Project not found" |
| `'proj-roster-archive'`, when `proj-roster` stands before it in the bundle | The new id of `proj-roster`, then `-archive`. The app gets 404 |
| The same two ids, with the longer one first | Both right |

An agent with `addToKnowledgeProjectVariables` shows the list under Trained Sources with the status Ready.

## Which values reach the app?

The two lists I used are in `tests/live`, and the answers are in `tests/standin.test.ts`.

| Stored in the kit | What the app gets |
| --- | --- |
| Text or a number in a `string` field | The value |
| A number, a number as text, or `{ "type": "number", "value": 3 }` in a `number` field | The number |
| `{ "type": "Select", "optionId": "in" }`, with the options as an object or a list | The name of the option |
| `"in"`, `"In repair"`, `{ "optionId": "in" }`, `{ "type": "Select", "value": "in" }`, or an id that is not in the options | Nothing |
| `{ "type": "DateTime", "dateTime": { "date": "2026-12-24" } }`, with or without a time | The date |
| `"2026-12-24"`, or `dateTime` as plain text | Nothing |
| Any value in a field of the type `text`, `date`, `select` or `checkbox` | Nothing |
| A key with its path, such as `/attributes/@name` | Nothing |
| A `Select` field without options | Every read of the list fails with "Cannot convert undefined or null to object" |
| A field with no type | The import answers 400, "Invalid bundle data: Required", with no field name. The unpatched kit for the cat foster group in Izmir has seven such fields, and the answer says "Required" seven times |

## What happens to a save?

| The app sends | Taskade answers |
| --- | --- |
| Names of columns and values that fit | 200, saved |
| A column name that does not exist | 200, and the name comes back in `ignoredKeys` |
| A choice that is not in the options | 200, and the column comes back in `ignoredKeys` |
| `"80"` to a number column | 200, saved as 80 |
| `"abc"` to a number column, or `12` to a text column | 200 with an empty `ignoredKeys`, and the value is gone |
| A value for a field of the type `text` or `select` | 501, "Field type select is not supported", and nothing is saved |
| `/text` | 200, and it becomes the text of the row |

## Not checked

- Automations. A Free workspace refuses a kit that holds one.
- Agent teams, templates and media.
- Import from GitHub and `.tsk` in the product. Both may name the app in another way.
