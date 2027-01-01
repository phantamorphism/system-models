# System models as a type of artifact

Adds system models to [artifacts](https://github.com/phantamorphism/artifacts): documents that agents and people edit together, live, with history, drafts and merging. An agent writes the description, and everybody who has the document open sees the drawing change. Artifacts knows nothing about system models. It is handed this type and serves it.

## See it

From the top of the repository, with Node 22 or later and git:

    npm run artifacts

It starts a server on this machine with two sample documents, and prints a link to the viewer and the command that connects Claude Code. The first start gets artifacts from GitHub and installs its npm packages into `packages/artifact/.artifacts/`. To use a checkout of your own, from commit `4a3c6e2` on (`d33fa9a` for Cell), run `npm ci` and `npm run build` there and set `ARTIFACTS=<path>`.

**Chat** in the viewer opens a panel in which you say what you want, and the model changes as you watch. If Claude Code or Codex is installed and signed in on this machine, it answers there without a key. Another model takes a line in `packages/artifact/example/.dev.vars`, such as `ANTHROPIC_API_KEY=...`. A key goes before the two programs, and `ARTIFACTS_CHAT` picks one. What there is to set is in [the README of artifacts](https://github.com/phantamorphism/artifacts#the-chat).

Everything runs under the one command: the server, and a small helper that starts Claude Code or Codex for each message. Both listen on this machine only, and the helper takes nothing but requests that the server has signed. Ctrl-C ends all of it, and so does any other end of that command. If something runs on port 8798 already, it says so and doesn't start. `--port 9000` takes another port. The documents are in `packages/artifact/example/.wrangler/state/` and stay there, and `--state <folder>` keeps them somewhere else.

**A file of yours** goes into the server that runs with one command, from any folder of the repository:

    npm run artifacts -- --put shop.txt

The document is called what the file is called, here `shop`, and the command prints a link to it. The same command again, after the file has changed, puts the new text in its place. That is one change in its history, so what was there before can be brought back, also what others changed in the meantime. It names each line that can't be read. `--port` says which server, if it isn't on 8798. It has to be one that was started from this copy of the repository, because the secret is there.

### In Cell

It also opens in [Cell](https://github.com/phantamorphism/workerd-desktop), in a window, with no server to start yourself. Cell gets it from Git, with Node and npm, and says when there is a new version:

    cell install phantamorphism/system-models

From a folder of yours, to work on it, from the top of the repository:

    npm run cell                      # builds what the app runs. Again after every update
    npm run cell -- --documents       # once, if you have documents from npm run artifacts: copies them, with their history
    cell .                            # adds it to Cell and opens it

- **`--documents` only reads** `packages/artifact/example/.wrangler/state`, or what `--state <folder>` names. Do it before the app runs, or stop it in Cell first. If the app has documents already nothing happens, unless you add `--replace`, which puts those aside. From then on the two go their own ways.
- **The chat** is the one of artifacts in Cell, with Claude Code from this machine, or an API key in the app's settings there.
- **Agents from outside can't connect**, such as Claude Code over MCP, because Cell lets in only the app's own windows. `--put` can't either. Use `npm run artifacts` for both, or give the text to the chat in the app.
- `ARTIFACTS=<path>` works as above. The app goes on using that folder.

What makes it an app is `artifacts/desktop`. `app.json` at the top of the repository and `cell/` are all there is here.

## Put it in your server

```js
import { builtInTypes, serveArtifacts } from 'artifacts/worker';
import { systemModels } from 'system-models-artifact';

const documents = serveArtifacts({ types: [...builtInTypes, systemModels] });
export class Artifact extends documents.Artifact {}
export class ArtifactIndex extends documents.ArtifactIndex {}
```

`artifacts` has to be installed there as its README says. It is not on npm, so it isn't listed as a dependency here: a package of that name on npm is somebody else's.

## What an agent does

It reads the description as plain text, exactly as it was written, and changes it with four tools:

| Tool | |
|---|---|
| `artifact_systemmodel_write` | the whole text: a new system, or a new start |
| `artifact_systemmodel_edit` | `{ edits: [{ old, new }] }` replaces exact text, as in a file. All or none |
| `artifact_systemmodel_bring` | `{ text }` puts a copy of another system model in this one, or brings that copy up to date, and says what is different |
| `artifact_systemmodel_rename` | `{ from, to }` changes a name everywhere it is used: a part, a type, a contract, a kind, a look, a flow or the system |

**Two models, one set of types:** the shared types are a model of their own, a `library`. Each model that uses them carries a copy, and `artifact_systemmodel_bring` refreshes it.

The guide that agents get is `src/guide.md`, then `FORMAT.md`, then the words of the platform libraries. `build.js` puts it together.

**Stored, with a remark:** every text, also one that can't be read yet. The reply names each new problem with its line, and so does reading the document, on lines that start with `#!`. They are not part of it, and are dropped if they come back.

**Refused:** replaced text that isn't there or is there twice, a name that is taken or can't be one, an empty description, more than 5,000 lines, a line of more than 8,000 characters. And what artifacts refuses for every type, such as changing a line that somebody else has changed since it was read.

## What people see

The library's drawing, in the document's own frame. Level, zoom and theme stay as they are when somebody changes the document. What was changed lights up in that person's colour, or whatever holds it when it is out of sight. The part, type or flow that is picked is what an agent beside the document hears of. **Text** opens the description next to the drawing. Whoever may edit can type in it, and each pause sends the lines that changed.

In a draft, **Changes** shows what merging it would do to main: new parts dark, removed ones as outlines, and a list of all of it. In an earlier version, **What changed** shows what has happened since. This needs artifacts from commit `ff756af` on. With an older one there is no button.

## How it is stored

One node for each line, inside the node of the line it is indented under. So history, drafts and merges go by line, and a block moves with everything in it. Empty lines belong to the line below them. Indentation is only noted where it isn't the usual two spaces. Line breaks become `\n`; otherwise the text comes back byte for byte.

- **The same line changed on both sides of a merge** is a conflict, also when different words changed. In artifacts a node that holds others can't have text, only attributes, and those aren't blended.
- **A search** shows a line with everything inside it, so a word deep in a block comes back more than once.
- **Another document** is only found when this one carries a copy of it, see `with` in `FORMAT.md`. A type of artifacts is handed one document and never looks into another, so nobody reads through a model what they couldn't open. Whoever brings a copy in has to be able to read the original, and everybody who reads the model can read the copy.

## Files

| | |
|---|---|
| `src/lines.js` | text to tree and back |
| `src/shape.js` | from one tree to another in few changes, and order after a move or merge |
| `src/names.js` | where a description names something |
| `src/type.js` | the type: schema, commands, checks, plain view |
| `src/viewer.js` | the script for the browser |
| `example/` | the server that `npm run artifacts` starts, and `--put` |
| `cell/` | the app for Cell, and what `npm run cell` does |

`npm test` needs nothing from artifacts. `npm run artifacts -- --check` runs the type in the real server, with the simulated browser that artifacts has for its tests. After that, `npm run test:start -w system-models-artifact` starts and ends `npm run artifacts` in every way it can end, and looks for processes that stay behind. In both, a small program stands in for Claude Code. `npm run cell -- --check` takes documents with a history from one to the other and compares all of it.

## Licence

MIT, like the rest. The platform libraries that come with it hold icons that others made. Their terms are at the start of the script that every browser gets, and in `packages/examples/ICONS.md`.
