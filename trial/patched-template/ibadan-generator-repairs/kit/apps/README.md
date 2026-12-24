# apps/

The app UI of the kit. The format is `FileSystemTree`: one JSON file that holds the source files of the app.

- A file is `{ "file": { "contents": "..." } }`.
- A directory is `{ "directory": { ... } }`.

`generators-in-shop.json` holds `src/App.tsx`, `src/main.tsx` and `src/index.css`. The app uses React and Tailwind.

`npm run validate` reads each file and shows how many source files it holds.

- The format: [Bundles & App Kits](https://www.taskade.com/docs/guides/bundles#the-spacebundledata-schema)
- Apps in Taskade: [How Taskade Genesis Works](https://docs.taskade.com/taskade-genesis/genesis/how-genesis-works)
