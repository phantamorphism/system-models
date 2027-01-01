# System models on Blueprint

The same systems, kept as a graph instead of as text. Blueprint is a graph engine with a document type of its own for [artifacts](https://github.com/phantamorphism/artifacts). It brings the document, the questions and commands that agents use, history, drafts and the board. This folder brings what makes it a system: the kinds of parts, how they look, the checks, the simulation and the 3D view. `packages/artifact` stays as it is: `npm run artifacts` keeps a system as text, with the text to type in beside the drawing.

**Blueprint is not in this repository, and neither is anything built from it.** To start it you need to be able to read Blueprint's repository. Without that this folder still builds and its tests still run.

## See it

With Node 22.6 or later, [Bun](https://bun.sh) and git:

    npm run blueprint

It prints a link to the viewer, with four of the examples in it. The first start gets Blueprint from GitHub into `packages/blueprint/.blueprint`, which git ignores, with the sign-in that Git has already. That works once `git ls-remote https://github.com/phantamorphism/blueprint` does. It takes the version that `"follows"` names in `package.json` here. Nothing raises that by itself, because the tests on GitHub can't read a private repository: change it by hand, and try `npm run blueprint -- --check` with it.

If there is a folder `blueprint` beside this repository, that is used as it is, and `BLUEPRINT=<path>` takes a checkout somewhere else. Run `bun install` in it once. Artifacts comes along with Blueprint. `ARTIFACTS=<path>` takes a checkout of your own, from commit `0020b2a` on.

It uses port 8812, and 8832 for the debugger of the server. `--port 9000` takes others. Documents are kept in `packages/blueprint/example/.wrangler/state/`, or where `--state <folder>` says. Documents of `npm run artifacts` can't be opened here, nor the other way round: keep the two folders apart. To take one along, put its text in with `--put`. Ctrl-C ends everything it started, and so does any other end of that command.

`npm run blueprint -- --put shop.txt` puts a file of yours into the server that runs, as `shop`, and the same again puts a newer text in its place. What is still there keeps its identity. A file with a line that can't be read is refused, and so is a library. The rest is as in the [README of packages/artifact](../artifact/README.md#see-it).

### In Cell

It is an app for [Cell](https://github.com/phantamorphism/workerd-desktop) too, called Systems on Blueprint there. Cell gets it from Git, and says when there is a new version:

    cell install phantamorphism/system-models#:packages/blueprint

It gets Blueprint in the same way as above, into Cell's own copy of this repository, so it needs the same. From a folder of yours, to work on it, from the top of the repository and with the same `BLUEPRINT` and `ARTIFACTS`:

    npm run cell:blueprint                                   # builds what it runs. Again after every update, of Blueprint too
    npm run cell:blueprint -- --documents                    # once: copies the documents of npm run blueprint, with their history
    cell packages/blueprint                                  # adds it to Cell and opens it

What is said about Cell in the [README of packages/artifact](../artifact/README.md#in-cell) holds here too.

## What is there

| | |
|---|---|
| **3D** | The view of `system-models`, as it is. **What changed** in a draft works too. |
| **Board** | Blueprint's, with the 3D body of each part on its card, and a field that is only planned drawn lighter on the card of its type. Whoever steps into a part or picks one is at the same place in the other view. |
| **Text** | The system as a description, to type and paste in. It is saved when one pauses, and what isn't saved, or isn't kept, is said above it. |
| **Questions** | Blueprint's, such as `outline` and `issues`, and `text` and `run`, which acts the system out and says what failed, was lost or came twice. |
| **Commands** | Blueprint's `edit`, and `describe`, which takes a whole description, `bring`, which puts in a copy of another document, such as a library of types that several systems use, `rename`, which gives a type another name wherever it is used, and `kind`, which defines a shape. |
| **Walks** | On the board one can step through each flow, and through a run of it with everything it sets off. |

## What is lost against `packages/artifact`

- Text is a view of its own, not beside the drawing.
- Comments, empty lines and the order of lines aren't kept, because what is stored is the graph. Above the text it says so, with the lines. One's own text stays in the field until the document is closed, or until one presses **Show it as it is stored**. Words that should stay go into a `note` or an `about`.
- A change with a mistake in it is refused as a whole. There is no half-written state: a text with a line that can't be read waits in the field, with that line named, and is gone if the document is closed before it is mended.
- Parts and flows are renamed by their label, and types, contracts, looks and kinds with `rename`. A type can't be given another label, because everything that uses it goes by its name.

A part can hold another system with `from`: one that is built in, or one that the document carries a copy of, as it is in `packages/artifact`. A copy is a node of the kind `document` with the other's text in it.

## How it fits together

- `src/vocabulary.js`: the kinds, as vocabularies. Each platform library is one, `@system-models/aws` for example.
- `src/graph.js`: from a description to a graph and back. What reads descriptions can so read a graph: the checks, the simulation and the drawing are the ones of `packages/library`, unchanged.
- `src/pack.js`: checks, walks, questions and commands. `src/view.js`: the views and the looks of the kinds.
- `src/editor.js`: the text that people type in. `src/typing.js`: how it goes together, line by line, with what others change meanwhile, and what of it isn't kept. Where two people change the same lines, the one who types is asked.
- `src/type.js` puts them together. It is handed Blueprint's `blueprintType`, so nothing here imports Blueprint.

`npm test` checks that every example goes into a graph and comes back the same. `npm run blueprint -- --check` does it in a real server, on ports 8814 and 8834, with what an agent does besides. `npm run cell:blueprint -- --check` takes documents into the app for Cell and compares them.

## License

MIT. `dist/core.js` has icons of others in it, under the terms in [ICONS.md](../examples/ICONS.md), which are in that file too.
